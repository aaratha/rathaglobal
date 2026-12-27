// Deploy via `supabase functions deploy create-checkout-session`.
// Secrets it needs (already configured - Edge Functions -> Secrets):
//   STRIPE_SECRET_KEY - Stripe secret key (sk_...)
//   SITE_URL          - e.g. https://rathaglobal.com
// Optional secret:
//   SELF_SERVE_SLUGS  - comma-separated product slugs that can be bought
//                       by card, e.g. "grr-report". Unset or empty = no
//                       self-serve checkout at all. product-price reads the
//                       same secret, and the Products page only shows
//                       "Buy now" for items product-price returns a price
//                       for - so this one secret is the on/off switch for
//                       the whole flow, with no code change or redeploy.
//   PAY_FIRST_CHECKOUT - "on" lets a signed-out visitor pay first and get
//                       their account by email afterwards (see
//                       supabase/pay-first-checkout.sql). Unset or anything
//                       else: signed-out buyers sign up first, as before.
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
//
// Called from PublicationsView.vue's buyNow() with { slug } (one item) and
// from CartView.vue with { slugs: [...] } (the cart's Buy now section), via
// supabase.functions.invoke, which forwards the signed-in user's JWT as
// the Authorization header automatically. Every item must pass the same
// checks; one Checkout Session covers them all, and stripe-webhook grants
// each one (metadata.product_ids).
import Stripe from 'npm:stripe@17'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { payFirstEnabled } from '../_shared/payFirst.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2025-02-24.acacia',
})

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const siteUrl = Deno.env.get('SITE_URL') ?? 'http://localhost:5173'

// Leave SELF_SERVE_SLUGS unset until the item's file is in the
// product-files bucket (grr-report's final PDF wasn't at launch), so nobody
// can pay for something they can't download yet. Enterprise and Open items
// are excluded separately below, by tier, whatever this list says.
// More than this in one checkout is almost certainly a mistake.
const MAX_ITEMS = 10

const SELF_SERVE_SLUGS = new Set(
  (Deno.env.get('SELF_SERVE_SLUGS') ?? '')
    .split(',')
    .map((slug) => slug.trim())
    .filter(Boolean),
)

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    // Signed out, supabase-js sends no Authorization header at all (with a
    // publishable key) or the public anon key, which isn't a user: either
    // way there's no user, which only pay-first checkout allows (below).
    const authHeader = req.headers.get('Authorization')

    // Scoped to the caller's own JWT - every query below runs as this
    // user, so RLS (not this function) decides what they can actually
    // read, same as download-product.
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: authHeader ? { Authorization: authHeader } : {} },
    })

    const { data: userData } = authHeader ? await supabase.auth.getUser() : { data: { user: null } }
    const user = userData?.user ?? null
    const body = await req.json()
    if (!user && !payFirstEnabled(body?.trial === true)) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }
    // Signed out: the email the buyer typed twice on the site (Stripe
    // shows it filled in). Without one (an old page still open), Stripe
    // asks for it as before.
    const guestEmail =
      !user && typeof body?.email === 'string' ? body.email.trim().slice(0, 254) : ''
    if (guestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail)) {
      return jsonResponse({ error: 'Please check the email address.' }, 400)
    }

    // A cart checkout sends slugs (and returns to the cart if cancelled).
    const fromCart = Array.isArray(body?.slugs)
    const requested: unknown[] = fromCart ? body.slugs : [body?.slug]
    const slugs = [
      ...new Set(requested.filter((v): v is string => typeof v === 'string' && v !== '')),
    ]
    if (slugs.length === 0) {
      return jsonResponse({ error: 'Missing slug.' }, 400)
    }
    if (slugs.length > MAX_ITEMS) {
      return jsonResponse({ error: `At most ${MAX_ITEMS} items per checkout.` }, 400)
    }

    const { data: found, error: productError } = await supabase
      .from('products')
      .select('id, slug, name, tier, stripe_price_id')
      .in('slug', slugs)
    if (productError || !found || found.length !== slugs.length) {
      return jsonResponse({ error: 'Product not found.' }, 404)
    }

    // Explicit tier check, not just "a price id happens to be set" - this
    // is the line that keeps Open (free) and Enterprise (negotiated,
    // manual) out of self-serve checkout even if a price id ever ends up
    // on one of those rows by mistake. SELF_SERVE_SLUGS narrows it
    // further, to just the Pro report, for now.
    const notForSale = found.filter(
      (p) => p.tier !== 'professional' || !p.stripe_price_id || !SELF_SERVE_SLUGS.has(p.slug),
    )
    if (notForSale.length > 0) {
      return jsonResponse(
        {
          error: `${notForSale.map((p) => p.name).join(', ')} ${notForSale.length === 1 ? 'is' : 'are'} not available for self-serve purchase.`,
        },
        400,
      )
    }

    // A bundle in the same order already includes its items - charge for
    // the bundle only, rather than twice.
    const { data: bundleRows } = await supabase
      .from('bundle_items')
      .select('bundle_product_id, item_product_id')
      .in(
        'bundle_product_id',
        found.map((p) => p.id),
      )
    const coveredByBundle = new Set((bundleRows ?? []).map((row) => row.item_product_id))
    const products = found
      .filter((p) => !coveredByBundle.has(p.id))
      .sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug))

    // Signed in: the account mustn't own it already, and needs a name for
    // the license stamp. Signed out (pay-first), there's no account to
    // check yet: claim-purchases refunds anything the account turns out to
    // own already, and Stripe's page asks for the name instead.
    if (user) {
      const { data: existingPurchases } = await supabase
        .from('purchases')
        .select('product_id')
        .eq('user_id', user.id)
        .in(
          'product_id',
          products.map((p) => p.id),
        )
      if (existingPurchases && existingPurchases.length > 0) {
        const owned = new Set(existingPurchases.map((row) => row.product_id))
        const names = products.filter((p) => owned.has(p.id)).map((p) => p.name)
        return jsonResponse(
          { error: `You already own ${names.join(', ')}.`, code: 'already_owned' },
          400,
        )
      }

      // The download is stamped "Licensed to <full name>" (download-product),
      // and the Stripe page tells the buyer it's personalized to their name -
      // so don't take payment until there is one. The Products page sends
      // people with an incomplete profile to /complete-profile first; this is
      // the server-side backstop for that.
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .maybeSingle()
      if (!profile?.full_name?.trim()) {
        return jsonResponse(
          {
            error: 'Please add your full name to your profile before buying.',
            code: 'profile_incomplete',
          },
          400,
        )
      }
    }

    // Metadata is mirrored onto the PaymentIntent too (not just the
    // Checkout Session) - charge.refunded/charge.dispute.created events
    // carry the Charge/PaymentIntent, not the Session, so the webhook
    // needs it there to know which purchases rows to revoke.
    //
    // custom_text/consent_collection below are page copy only - they
    // don't touch the Stripe Price's own Product name/description, which
    // is set in the Stripe Dashboard and still shows as whatever's
    // configured there. The Terms of Service link is the site's one
    // combined Terms page (not the Subscription and License Terms PDF,
    // which isn't public - see notices.ts for the same substitution).
    const names = products.map((p) => p.name)
    const nameList =
      names.length <= 1
        ? (names[0] ?? '')
        : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
    // product_ids is what stripe-webhook reads; product_id stays for a
    // single item so the metadata reads the same as before carts.
    const productIds = products.map((p) => p.id).join(',')
    // A pay-first session carries flow=pay_first instead of a user_id;
    // stripe-webhook then saves it as a pending purchase for the email
    // the buyer gives Stripe.
    const metadata: Record<string, string> = user
      ? { user_id: user.id, product_ids: productIds }
      : { flow: 'pay_first', product_ids: productIds }
    if (products.length === 1) metadata.product_id = products[0]!.id

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      // Card (which includes Apple Pay and Google Pay) and Link only - all
      // settle immediately, so checkout.session.completed arrives already
      // paid and the thank-you page can hand over the download within
      // seconds. Delayed methods like bank debits would leave a buyer who
      // has "paid" waiting days for access. stripe-webhook still handles
      // checkout.session.async_payment_succeeded in case this changes.
      payment_method_types: ['card', 'link'],
      line_items: products.map((p) => ({ price: p.stripe_price_id!, quantity: 1 })),
      // Signed in, the email is the account's; signed out, Stripe asks for
      // it, along with the name to print on the license (the account's
      // profile name, if the email turns out to have one already).
      ...(user
        ? { customer_email: user.email, client_reference_id: user.id }
        : {
            ...(guestEmail ? { customer_email: guestEmail } : {}),
            // Only the license name: Stripe shows an optional field behind
            // an awkward checkbox, so organization (and country) are asked
            // on /complete-profile after the first sign-in instead.
            custom_fields: [
              {
                key: 'license_name',
                label: { type: 'custom' as const, custom: 'Full name for your license' },
                type: 'text' as const,
                text: { minimum_length: 2, maximum_length: 100 },
              },
            ],
          }),
      metadata,
      payment_intent_data: {
        metadata,
        description: `${names.join('; ')} — Ratha Global`.slice(0, 1000),
      },
      consent_collection: { terms_of_service: 'required' },
      // The refund/liability sentence restates Terms v1.1 sections 3.5 and
      // 4.6 (fees are non-refundable once access is provided, except for a
      // release delay of more than 60 days or where required by law) -
      // it's the only place a buyer sees that before paying, since Terms
      // v1.1 itself isn't public (Schedule 1 has prices - see
      // CLAUDE.local.md section 1, rule 3), so don't reword it without
      // checking with Aseem/counsel first.
      custom_text: {
        terms_of_service_acceptance: {
          message: `I agree to the [Ratha Global Terms of Service](${siteUrl}/terms), which include the license terms for ${nameList}.`,
        },
        submit: {
          message: `${nameList} — a one-time purchase for one named user (you), personalized to your name and license. Provided "as is," with no warranty as to accuracy or fitness for any purpose. Fees are non-refundable once access is provided, except for a release delay of more than 60 days or where required by law.`,
        },
        // Pay-first only: what happens after paying, kept apart from the
        // license sentence above.
        ...(user
          ? {}
          : {
              after_submit: {
                message:
                  "After payment we'll email you a link to sign in and download your copy. If you're new to Ratha Global, opening it creates your free account.",
              },
            }),
      },
      // {CHECKOUT_SESSION_ID} is filled in by Stripe. The thank-you page
      // uses it to find the purchases rows this payment created (they
      // carry stripe_checkout_session_id) and waits for the webhook to
      // write them.
      // Signed out, the buyer has no session to see the download with yet:
      // /checkout/sent says to check their email instead.
      success_url: `${siteUrl}/checkout/${user ? 'success' : 'sent'}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}${fromCart ? '/cart' : '/publications'}?checkout=cancelled`,
    })

    return jsonResponse({ url: session.url })
  } catch (err) {
    console.error('create-checkout-session error', err)
    return jsonResponse({ error: 'Could not start checkout.' }, 500)
  }
})
