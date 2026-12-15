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
//                           charge.refunded, and charge.dispute.created -
//                           adding event types to it doesn't rotate this
//                           secret.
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
  const userId = session.metadata?.user_id
  const productId = session.metadata?.product_id

  if (!userId || !productId || session.payment_status !== 'paid') {
    console.error('checkout.session.completed missing metadata or unpaid:', session.id)
    return
  }

  // Re-loads the product fresh rather than trusting metadata beyond the
  // two ids - also protects against the product being retiered or
  // unpublished between session creation and this event arriving.
  const { data: product, error: productError } = await supabaseAdmin
    .from('products')
    .select('id, tier, stripe_price_id')
    .eq('id', productId)
    .maybeSingle()
  if (productError || !product || product.tier !== 'professional' || !product.stripe_price_id) {
    console.error('checkout.session.completed for an ineligible product:', productId)
    return
  }

  const paymentIntentId =
    typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id

  // Bundle expansion mirrors claim_license_seat() in schema.sql: grant the
  // product itself plus everything bundle_items says it includes.
  const { data: bundleItems } = await supabaseAdmin
    .from('bundle_items')
    .select('item_product_id')
    .eq('bundle_product_id', product.id)

  const productIds = [product.id, ...(bundleItems ?? []).map((row) => row.item_product_id)]

  const { error } = await supabaseAdmin.from('purchases').upsert(
    productIds.map((id) => ({
      user_id: userId,
      product_id: id,
      stripe_checkout_session_id: session.id,
      stripe_payment_intent_id: paymentIntentId ?? null,
    })),
    { onConflict: 'user_id,product_id' },
  )
  if (error) console.error('Failed to record purchase', error)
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
  if (error) console.error('Failed to revoke purchase', error)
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

    switch (event.type) {
      case 'checkout.session.completed':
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
    console.error('stripe-webhook error', err)
    return new Response('Internal error.', { status: 500 })
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
})
