// Deploy via `supabase functions deploy product-price`.
// Secrets it needs (already configured for the other two Stripe
// functions - Edge Functions -> Secrets):
//   STRIPE_SECRET_KEY - Stripe secret key (sk_...)
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
//
// Returns the live Stripe price for a self-serve product, so
// ProductsView.vue can show it without an amount ever being hardcoded in
// this public repository (CLAUDE.local.md section 1, rule 3) - Stripe and
// Dilip's pricing sheet are the only places a price actually lives.
// Signed-in only, same as the other two functions, even though nothing
// here is per-user - there's no reason to expose it to a visitor who
// hasn't even created an account yet.
//
// The live Stripe Price's unit_amount is what the card is actually
// charged, which per CLAUDE.local.md section 3 may run higher than
// Dilip's list price (unconfirmed whether that's deliberate, e.g. to
// cover card fees). To show the list price instead, set a `list_amount`
// metadata key on the Stripe Price itself (Dashboard -> that Price ->
// Metadata), value = the list price in the price's smallest currency unit
// as a string (e.g. "49900" for $499.00) - no code change or redeploy
// needed after that. Falls back to unit_amount (the charged amount) if
// that metadata isn't set.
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

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }

    const { slug } = await req.json()
    if (typeof slug !== 'string' || !slug) {
      return jsonResponse({ error: 'Missing slug.' }, 400)
    }

    const { data: product, error: productError } = await supabase
      .from('products')
      .select('tier, stripe_price_id')
      .eq('slug', slug)
      .maybeSingle()
    if (productError || !product || product.tier !== 'professional' || !product.stripe_price_id) {
      return jsonResponse({ error: 'No live price for this item.' }, 404)
    }

    const price = await stripe.prices.retrieve(product.stripe_price_id)
    const listAmount = Number.parseInt(price.metadata?.list_amount ?? '', 10)
    const amount = Number.isFinite(listAmount) && listAmount > 0 ? listAmount : price.unit_amount
    if (!amount) {
      return jsonResponse({ error: 'No live price for this item.' }, 404)
    }

    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: price.currency.toUpperCase(),
      minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
    }).format(amount / 100)

    return jsonResponse({ formatted })
  } catch (err) {
    console.error('product-price error', err)
    return jsonResponse({ error: 'Could not look up this price.' }, 500)
  }
})
