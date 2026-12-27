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
//   SITE_URL              - same as create-checkout-session; the pay-first
//                           sign-in link lands on SITE_URL/checkout/success.
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are reserved - the Edge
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
import Stripe from 'npm:stripe@17'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { customField, sendClaimLink } from '../_shared/payFirst.ts'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2025-02-24.acacia',
})
const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? ''

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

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
  if (session.metadata?.flow === 'pay_first') {
    await handlePayFirstCompleted(session)
    return
  }
  const userId = session.metadata?.user_id
  // product_ids (comma-separated) since the cart; product_id alone for
  // sessions created before it.
  const requestedIds = (session.metadata?.product_ids ?? session.metadata?.product_id ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
  if (!userId || requestedIds.length === 0 || session.payment_status !== 'paid') {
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
    { onConflict: 'user_id,product_id' },
  )
  // Thrown, not just logged - claimEvent() below has already recorded this
  // event as handled by the time this runs, so the caller needs to see the
  // failure in order to un-claim it and let Stripe's retry actually retry.
  if (error) throw error
}

// Pay-first checkout (supabase/pay-first-checkout.sql): a signed-out
// buyer has no account to grant to yet. The payment is saved as a pending
// purchase under the email they gave Stripe, and a sign-in link goes to
// that email; claim-purchases grants it once they open it. Accepted
// whatever PAY_FIRST_CHECKOUT says now: the buyer has already paid.
async function handlePayFirstCompleted(session: Stripe.Checkout.Session) {
  const email = session.customer_details?.email?.trim()
  const productIds = (session.metadata?.product_ids ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
  if (!email || productIds.length === 0 || session.payment_status !== 'paid') {
    console.error('pay-first checkout missing email/products or unpaid:', session.id)
    return
  }
  const paymentIntentId =
    typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
  const licenseName = customField(session.custom_fields, 'license_name')
  const organization = customField(session.custom_fields, 'organization')

  // Keyed on the Checkout Session, so a retried event can't save it twice.
  const { error: insertError } = await supabaseAdmin.from('pending_purchases').upsert(
    {
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: paymentIntentId ?? null,
      email,
      license_name: licenseName,
      organization,
      product_ids: productIds,
    },
    { onConflict: 'stripe_checkout_session_id', ignoreDuplicates: true },
  )
  if (insertError) throw insertError

  const { data: pending, error: readError } = await supabaseAdmin
    .from('pending_purchases')
    .select('id, link_sent_at, claimed_at')
    .eq('stripe_checkout_session_id', session.id)
    .single()
  if (readError) throw readError
  if (pending.link_sent_at || pending.claimed_at) return

  // Not thrown if it fails: the payment is saved either way, and the
  // "check your email" page can send the link again (as can the daily
  // reminder) - better than Stripe retrying the whole event.
  const sent = await sendClaimLink({ email, sessionId: session.id, licenseName, organization })
  if (sent) {
    await supabaseAdmin
      .from('pending_purchases')
      .update({ link_sent_at: new Date().toISOString() })
      .eq('id', pending.id)
  }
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

  // A pay-first purchase not yet claimed can't be claimed after this.
  const { error: pendingError } = await supabaseAdmin
    .from('pending_purchases')
    .update({ cancelled_at: new Date().toISOString() })
    .eq('stripe_payment_intent_id', paymentIntentId)
    .is('claimed_at', null)
    .is('cancelled_at', null)
  // No such table (42P01, or PGRST205 from the API): pay-first-checkout.sql
  // hasn't been run, so there's nothing to cancel.
  if (pendingError && !['42P01', 'PGRST205'].includes(pendingError.code)) throw pendingError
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
