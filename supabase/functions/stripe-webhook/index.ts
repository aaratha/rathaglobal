// Deploy via the Supabase Dashboard: Edge Functions -> Deploy a new function
// -> name it "stripe-webhook" -> paste this file's contents -> turn OFF
// "Enforce JWT Verification" for this one function. That's required - Stripe
// calls this directly with no Supabase JWT at all, so the platform's default
// "reject requests without a valid Authorization header" would block every
// delivery. The Stripe signature check below is this endpoint's actual auth.
//
// Secrets it needs (Edge Functions -> Secrets in the dashboard):
//   STRIPE_SECRET_KEY     - same Stripe secret key as create-checkout-session
//   STRIPE_WEBHOOK_SECRET - signing secret for this endpoint (whsec_...), from
//                           the Stripe Dashboard once this function's URL is
//                           registered as a webhook endpoint there, listening
//                           for checkout.session.completed
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are reserved - the Edge
// Functions runtime injects them automatically and won't let you set them
// yourself. The service role key is what lets this function write to
// purchases despite that table having no insert policy for regular users
// (see schema.sql) - only the server is meant to ever create a purchase row.
import Stripe from 'npm:stripe@17'
import { createClient } from 'npm:@supabase/supabase-js@2'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-06-20',
})
const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? ''

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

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

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session
    const userId = session.metadata?.user_id
    // One checkout can cover a whole cart - see the comment on
    // create-checkout-session's session creation call for why this is a
    // comma-joined string rather than a real array.
    const productIds = session.metadata?.product_ids?.split(',').filter(Boolean)

    if (userId && productIds && productIds.length > 0 && session.payment_status === 'paid') {
      const { error } = await supabaseAdmin.from('purchases').upsert(
        productIds.map((productId) => ({ user_id: userId, product_id: productId })),
        { onConflict: 'user_id,product_id' },
      )

      if (error) {
        console.error('Failed to record purchase', error)
        return new Response('Failed to record purchase.', { status: 500 })
      }
    } else {
      console.error('checkout.session.completed missing metadata or unpaid:', session.id)
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
})
