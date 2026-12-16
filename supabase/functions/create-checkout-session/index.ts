// Deploy via `supabase functions deploy create-checkout-session`.
// Secrets it needs (already configured - Edge Functions -> Secrets):
//   STRIPE_SECRET_KEY - Stripe secret key (sk_...)
//   SITE_URL          - e.g. https://rathaglobal.com
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
//
// Called from ProductsView.vue's buyNow() via
// supabase.functions.invoke('create-checkout-session', { body: { slug } }),
// which forwards the signed-in user's JWT as the Authorization header
// automatically. One product per session - there's no cart in this UI.
import Stripe from 'npm:stripe@17'
import { createClient } from 'npm:@supabase/supabase-js@2'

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

// Empty for now: the Dec 16 launch covers the free Open Access report and
// accounts, not Pro self-serve - grr-report's final PDF doesn't exist yet
// (see CLAUDE.local.md section 15), so there's nothing to sell. Add
// 'grr-report' back here and in ProductsView.vue's matching
// SELF_SERVE_SLUGS once that file is uploaded. Enterprise items are
// excluded separately below, by tier, regardless of this list.
const SELF_SERVE_SLUGS = new Set<string>([])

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
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }

    // Scoped to the caller's own JWT - every query below runs as this
    // user, so RLS (not this function) decides what they can actually
    // read, same as download-product.
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }
    const user = userData.user

    const { slug } = await req.json()
    if (typeof slug !== 'string' || !slug) {
      return jsonResponse({ error: 'Missing slug.' }, 400)
    }

    const { data: product, error: productError } = await supabase
      .from('products')
      .select('id, name, tier, stripe_price_id')
      .eq('slug', slug)
      .maybeSingle()
    if (productError || !product) {
      return jsonResponse({ error: 'Product not found.' }, 404)
    }
    // Explicit tier check, not just "a price id happens to be set" - this
    // is the line that keeps Open (free) and Enterprise (negotiated,
    // manual) out of self-serve checkout even if a price id ever ends up
    // on one of those rows by mistake. SELF_SERVE_SLUGS narrows it
    // further, to just the Pro report, for now.
    if (product.tier !== 'professional' || !product.stripe_price_id || !SELF_SERVE_SLUGS.has(slug)) {
      return jsonResponse({ error: 'This item is not available for self-serve purchase.' }, 400)
    }

    const { data: existingPurchase } = await supabase
      .from('purchases')
      .select('product_id')
      .eq('user_id', user.id)
      .eq('product_id', product.id)
      .maybeSingle()
    if (existingPurchase) {
      return jsonResponse({ error: 'You already own this item.' }, 400)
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
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price: product.stripe_price_id, quantity: 1 }],
      customer_email: user.email,
      client_reference_id: user.id,
      metadata: { user_id: user.id, product_id: product.id },
      payment_intent_data: {
        metadata: { user_id: user.id, product_id: product.id },
        description: `${product.name} — Ratha Global`,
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
          message: `I agree to the [Ratha Global Terms of Service](${siteUrl}/terms), which include the license terms for ${product.name}.`,
        },
        submit: {
          message: `${product.name} — a one-time purchase for one named user (you), personalized to your name and license. Provided "as is," with no warranty as to accuracy or fitness for any purpose. Fees are non-refundable once access is provided, except for a release delay of more than 60 days or where required by law.`,
        },
      },
      success_url: `${siteUrl}/products?checkout=success`,
      cancel_url: `${siteUrl}/products?checkout=cancelled`,
    })

    return jsonResponse({ url: session.url })
  } catch (err) {
    console.error('create-checkout-session error', err)
    return jsonResponse({ error: 'Could not start checkout.' }, 500)
  }
})
