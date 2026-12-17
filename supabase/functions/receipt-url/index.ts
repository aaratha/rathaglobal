// Deploy via `supabase functions deploy receipt-url`.
// Secrets it needs (already configured - Edge Functions -> Secrets):
//   STRIPE_SECRET_KEY - same Stripe secret key as the other Stripe functions
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
//
// Returns the Stripe-hosted receipt URL for one of the caller's own paid
// purchases. Stripe already emails every buyer a receipt (confirmed live:
// the real Pro report charge has both receipt_email and receipt_number
// set), but that's the only place it lives today - nothing on the site
// lets a buyer get back to it later (e.g. to expense a purchase), so
// PurchaseHistoryView.vue and CheckoutSuccessView.vue call this to add a
// direct "View receipt" link next to each paid item.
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

    // Scoped to the caller's own JWT, same pattern as download-product and
    // create-checkout-session - RLS only lets this query see the caller's
    // own purchases rows, so a payment_intent_id you don't own returns
    // nothing and this function never calls Stripe for it.
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }

    const { payment_intent_id } = await req.json()
    if (typeof payment_intent_id !== 'string' || !payment_intent_id) {
      return jsonResponse({ error: 'Missing payment_intent_id.' }, 400)
    }

    const { data: owned, error: ownedError } = await supabase
      .from('purchases')
      .select('id')
      .eq('stripe_payment_intent_id', payment_intent_id)
      .limit(1)
      .maybeSingle()
    if (ownedError || !owned) {
      return jsonResponse({ error: 'No receipt for this purchase.' }, 404)
    }

    const paymentIntent = await stripe.paymentIntents.retrieve(payment_intent_id, {
      expand: ['latest_charge'],
    })
    const charge = paymentIntent.latest_charge
    const url = typeof charge === 'string' ? null : charge?.receipt_url
    if (!url) {
      return jsonResponse({ error: 'No receipt for this purchase.' }, 404)
    }

    return jsonResponse({ url })
  } catch (err) {
    console.error('receipt-url error', err)
    return jsonResponse({ error: 'Could not look up this receipt.' }, 500)
  }
})
