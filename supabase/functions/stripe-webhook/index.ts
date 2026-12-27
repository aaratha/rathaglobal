// Deploy via `supabase functions deploy stripe-webhook --no-verify-jwt`.
// Stripe calls this directly with no Supabase JWT at all, so the
// platform's default "reject requests without a valid Authorization
// header" must stay OFF for this one function - the Stripe signature
// check below is this endpoint's actual authentication.
//
// Secrets it needs (already configured - Edge Functions -> Secrets):
//   STRIPE_SECRET_KEY     - same Stripe secret key as create-checkout-session
//   STRIPE_WEBHOOK_SECRET - signing secret for this endpoint (whsec_...).
//                           The live endpoint already points here and is
//                           subscribed to checkout.session.completed,
//                           charge.refunded, and charge.dispute.created
//                           (add checkout.session.async_payment_succeeded
//                           too - see the switch below) - adding event
//                           types to it doesn't rotate this secret.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are reserved - the Edge
// Functions runtime injects them automatically. The service role key is
// what lets this function write to purchases/stripe_events despite
// neither table having a policy for regular users - only the server is
// meant to ever create a purchase row.
//
// This endpoint also receives checkout.session.completed for unrelated
// Stripe Payment Links (e.g. a custom one-off invoice created directly in
// the Stripe Dashboard) - those sessions carry no user_id/product_id
// metadata, so they fall through to the "missing metadata" log line below
// and are acknowledged without creating a purchase. That's intentional:
// this function only ever grants access for sessions it recognizes.
//
// Pay-first checkout. A session create-checkout-session started for
// someone who wasn't signed in carries metadata.guest = "1" and no
// user_id. The account is made here, after the payment, from the email
// address the buyer gave Stripe (guestAccountFor below); if that address
// already has an account, the purchase goes to that one. Either way the
// rows land on an account, so everything downstream (Your Products,
// refunds, account deletion) works as for any other purchase. Needs
// supabase/guest-checkout.sql to have been run.
import Stripe from 'npm:stripe@17'
import { createClient } from 'npm:@supabase/supabase-js@2'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2025-02-24.acacia',
})
const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? ''

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

// Marks an account a guest payment created, with that payment's Checkout
// Session id (app_metadata, which only the service role can write). Until
// its owner first signs in, that session id is the only proof anyone has
// of being the buyer: checkout-status and download-product hand the
// download to whoever holds it, for this account only, for a day, and not
// once the account has been signed in to. An account that
// existed before the payment never carries the payment's id, so paying
// with someone else's email address gets nothing out of their account.
const CREATED_BY_CHECKOUT = 'created_by_checkout'

function customField(session: Stripe.Checkout.Session, key: string) {
  return session.custom_fields?.find((field) => field.key === key)?.text?.value?.trim() ?? ''
}

// Stripe gives the card's country as a two-letter code; profiles.country
// is the name, as typed on the sign-up form.
function countryName(code: string | null | undefined) {
  if (!code) return ''
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? ''
  } catch {
    return ''
  }
}

// The account a guest payment's purchase goes to: a new one for the email
// address given at Stripe, or the one that address already has. null (and
// logged) if Stripe has no email for the session, which a retry can't fix.
//
// A new account's profile is filled in by handle_new_user (schema.sql)
// from the metadata below: the name on the license is its full_name, which
// is what download-product stamps. Its email is marked confirmed so its
// owner's first sign-in is an ordinary sign-in link - nobody can sign in
// to it without receiving that link. An existing account is left exactly
// as it is: the name typed at Stripe doesn't replace its own.
async function guestAccountFor(session: Stripe.Checkout.Session): Promise<string | null> {
  const email = session.customer_details?.email?.trim().toLowerCase()
  if (!email) {
    console.error('guest checkout.session.completed with no email:', session.id)
    return null
  }
  const licensee = customField(session, 'licensee') || session.customer_details?.name?.trim() || ''
  const company = customField(session, 'organization')
  const country = countryName(session.customer_details?.address?.country)

  const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      ...(licensee ? { full_name: licensee } : {}),
      ...(company ? { company } : {}),
      ...(country ? { country } : {}),
    },
    app_metadata: { [CREATED_BY_CHECKOUT]: session.id },
  })
  if (created?.user) return created.user.id

  // Usually: the address already has an account. Whatever the error was,
  // that's the thing to find out, rather than relying on its wording.
  const { data: existingId, error: lookupError } = await supabaseAdmin.rpc('user_id_for_email', {
    p_email: email,
  })
  if (lookupError) throw lookupError
  if (!existingId) throw createError ?? new Error('Could not create the buyer account.')
  return existingId as string
}

// Writes who the license is for, and its number, onto the Stripe payment:
// its description and metadata. That is what shows on the payment in the
// Stripe Dashboard, so a payment and a license can be matched from either
// side. Stripe sends its receipt email when the card is charged, which is
// before the license exists, so don't count on this reaching that email.
// Never fails the grant: an error here is logged and left.
async function labelPayment(
  paymentIntentId: string | null | undefined,
  userId: string,
  sessionId: string,
) {
  if (!paymentIntentId) return
  try {
    const [{ data: rows }, { data: profile }] = await Promise.all([
      supabaseAdmin
        .from('purchases')
        .select('license_number, products ( name, storage_path )')
        .eq('user_id', userId)
        .eq('stripe_checkout_session_id', sessionId),
      supabaseAdmin.from('profiles').select('full_name').eq('id', userId).maybeSingle(),
    ])
    const licensed = (
      (rows ?? []) as unknown as {
        license_number: string | null
        products: { name: string; storage_path: string | null } | null
      }[]
    ).filter((row) => row.license_number && row.products)
    if (licensed.length === 0) return
    // The rows with a file are the ones a download is stamped from; a
    // bundle's own row has no file.
    const withFile = licensed.filter((row) => row.products!.storage_path)
    const shown = withFile.length > 0 ? withFile : licensed
    const licensee = profile?.full_name?.trim() ?? ''
    const items = shown.map((row) => `${row.products!.name} (License ${row.license_number})`)
    await stripe.paymentIntents.update(paymentIntentId, {
      description: [items.join('; '), licensee ? `Licensed to ${licensee}` : '', 'Ratha Global']
        .filter(Boolean)
        .join(' — ')
        .slice(0, 1000),
      metadata: {
        user_id: userId,
        license_numbers: shown.map((row) => row.license_number).join(',').slice(0, 500),
        ...(licensee ? { licensee: licensee.slice(0, 500) } : {}),
      },
    })
  } catch (err) {
    console.error('could not label the payment with its license:', sessionId, err)
  }
}

// Returns false (and logs) if this event was already processed, so the
// caller can skip reprocessing instead of granting/revoking twice.
async function claimEvent(event: Stripe.Event): Promise<boolean> {
  const { error } = await supabaseAdmin
    .from('stripe_events')
    .insert({ id: event.id, type: event.type })
  if (error) {
    // Unique violation on the primary key = already handled. Any other
    // error is worth surfacing (return 500 below so Stripe retries).
    if (error.code === '23505') return false
    throw error
  }
  return true
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const guest = !session.metadata?.user_id && session.metadata?.guest === '1'
  let userId: string | null | undefined = session.metadata?.user_id
  // product_ids (comma-separated) since the cart; product_id alone for
  // sessions created before it.
  const requestedIds = (session.metadata?.product_ids ?? session.metadata?.product_id ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
  if ((!userId && !guest) || requestedIds.length === 0 || session.payment_status !== 'paid') {
    console.error('checkout.session.completed missing metadata or unpaid:', session.id)
    return
  }

  // Re-loads the products fresh rather than trusting metadata beyond the
  // ids - also protects against a product being retiered or unpublished
  // between session creation and this event arriving.
  const { data: products, error: productError } = await supabaseAdmin
    .from('products')
    .select('id, tier, stripe_price_id')
    .in('id', requestedIds)
  if (productError) throw productError
  const eligible = (products ?? []).filter((p) => p.tier === 'professional' && p.stripe_price_id)
  for (const id of requestedIds) {
    if (!eligible.some((p) => p.id === id)) {
      console.error('checkout.session.completed for an ineligible product:', id, session.id)
    }
  }
  if (eligible.length === 0) return

  // Only now, with a paid session for something that's really for sale,
  // is an account made for a guest.
  if (guest) userId = await guestAccountFor(session)
  if (!userId) return

  const paymentIntentId =
    typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id

  // Bundle expansion mirrors claim_license_seat() in schema.sql: grant each
  // product itself plus everything bundle_items says it includes.
  const eligibleIds = eligible.map((p) => p.id)
  const { data: bundleItems } = await supabaseAdmin
    .from('bundle_items')
    .select('item_product_id')
    .in('bundle_product_id', eligibleIds)
  const productIds = [
    ...new Set([...eligibleIds, ...(bundleItems ?? []).map((row) => row.item_product_id)]),
  ]

  const { error } = await supabaseAdmin.from('purchases').upsert(
    productIds.map((id) => ({
      user_id: userId,
      product_id: id,
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: paymentIntentId ?? null,
    })),
    // A signed-in buyer was checked for owning any of this before paying,
    // so a conflict is only ever this same session again (or a row granted
    // some other way, which the payment now covers). A guest wasn't: their
    // email's account may already own it through an earlier payment. That
    // row is left alone - overwriting its Stripe ids would tie it to this
    // payment, and refunding the duplicate would then take the access the
    // first payment bought.
    { onConflict: 'user_id,product_id', ignoreDuplicates: guest },
  )
  // Thrown, not just logged - claimEvent() below has already recorded this
  // event as handled by the time this runs, so the caller needs to see the
  // failure in order to un-claim it and let Stripe's retry actually retry.
  if (error) throw error

  if (guest) {
    // What this payment actually added. Anything paid for that isn't
    // among it was already owned: paid for twice.
    const { data: granted, error: grantedError } = await supabaseAdmin
      .from('purchases')
      .select('product_id')
      .eq('user_id', userId)
      .eq('stripe_checkout_session_id', session.id)
    if (grantedError) throw grantedError
    const grantedIds = new Set((granted ?? []).map((row) => row.product_id))
    const paidTwice = eligibleIds.filter((id) => !grantedIds.has(id))
    if (paidTwice.length > 0) {
      // checkout-status tells the buyer when nothing was added; the refund
      // is done by hand. Refund in part if something was granted: a full
      // refund revokes every row this payment created (charge.refunded).
      console.error(
        'DUPLICATE PAYMENT - needs a refund: a guest paid for items their account already owns:',
        paidTwice.join(','),
        grantedIds.size === 0 ? '(nothing new granted: refund in full)' : '(refund in part)',
        session.id,
        paymentIntentId,
      )
    }
    if (grantedIds.size === 0) return
  }

  await labelPayment(paymentIntentId, userId, session.id)
}

// charge.refunded fires for a partial refund too - amount_refunded equals
// amount_captured only once the charge is refunded in full, which is the
// only case access should actually be revoked for.
async function handleChargeRefunded(charge: Stripe.Charge) {
  if (charge.amount_refunded < charge.amount_captured) return
  await revokeByPaymentIntent(charge.payment_intent)
}

async function handleDisputeCreated(dispute: Stripe.Dispute) {
  await revokeByPaymentIntent(dispute.payment_intent)
}

async function revokeByPaymentIntent(paymentIntent: string | Stripe.PaymentIntent | null) {
  const paymentIntentId = typeof paymentIntent === 'string' ? paymentIntent : paymentIntent?.id
  if (!paymentIntentId) return

  const { error } = await supabaseAdmin
    .from('purchases')
    .delete()
    .eq('stripe_payment_intent_id', paymentIntentId)
  // Thrown, same reason as handleCheckoutCompleted above.
  if (error) throw error
}

Deno.serve(async (req) => {
  const signature = req.headers.get('Stripe-Signature')
  const body = await req.text()

  if (!signature) {
    return new Response('Missing Stripe-Signature header.', { status: 400 })
  }

  let event: Stripe.Event
  try {
    // constructEventAsync, not the sync constructEvent - Deno's SubtleCrypto
    // (which Stripe's signature check uses under the hood) is async-only.
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret)
  } catch (err) {
    console.error('Webhook signature verification failed', err)
    return new Response('Invalid signature.', { status: 400 })
  }

  try {
    const isNewEvent = await claimEvent(event)
    if (!isNewEvent) {
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    try {
      switch (event.type) {
        // async_payment_succeeded is the "paid" event for a delayed payment
        // method (completed arrives with payment_status 'unpaid' for those,
        // which handleCheckoutCompleted skips). Checkout is card/Link only
        // today, so this shouldn't fire - but if a delayed method is ever
        // enabled, the buyer still gets access once the money arrives.
        case 'checkout.session.completed':
        case 'checkout.session.async_payment_succeeded':
          await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session)
          break
        case 'charge.refunded':
          await handleChargeRefunded(event.data.object as Stripe.Charge)
          break
        case 'charge.dispute.created':
          await handleDisputeCreated(event.data.object as Stripe.Dispute)
          break
        default:
          break
      }
    } catch (err) {
      // claimEvent() already recorded this event as handled, before the
      // outcome of actually handling it was known - a failure here must
      // un-claim it, or a paying customer could be left with no purchases
      // row and no way to retry (Stripe's retry would see the id already
      // in stripe_events and skip it as a duplicate forever).
      await supabaseAdmin.from('stripe_events').delete().eq('id', event.id)
      throw err
    }
  } catch (err) {
    console.error('stripe-webhook error', err)
    return new Response('Internal error.', { status: 500 })
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
})
