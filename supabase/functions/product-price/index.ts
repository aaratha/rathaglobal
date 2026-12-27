// Deploy via `supabase functions deploy product-price`.
// Secrets it needs (already configured for the other two Stripe
// functions - Edge Functions -> Secrets):
//   STRIPE_SECRET_KEY - Stripe secret key (sk_...)
//   SELF_SERVE_SLUGS  - optional; same comma-separated list
//                       create-checkout-session reads. Only those items get
//                       a price back, and the Products page only shows
//                       "Buy now" for items that have one.
//   PAY_FIRST_CHECKOUT - optional; "on" also returns pay_first: true, so
//                       the page sends signed-out buyers straight to
//                       checkout (see create-checkout-session).
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
//
// Returns the live Stripe price for a self-serve product, so
// ProductsView.vue can show it without an amount ever being hardcoded in
// this public repository (CLAUDE.local.md section 1, rule 3) - Stripe and
// Dilip's pricing sheet are the only places a price actually lives.
// Open to signed-out visitors too (the Publications page is public), so it
// doesn't check who's calling. It still only ever answers for slugs in
// SELF_SERVE_SLUGS - every other item comes back with no price - so this
// exposes nothing the page doesn't already show. Keep JWT verification on
// when deploying: supabase-js sends the public anon key when nobody is
// signed in, which passes it.
//
// The live Stripe Price's unit_amount is exactly what the card is
// charged: the list price plus a processing fee of
// PAYMENT_FEE_PERCENT. The Publications page shows the list price with
// the fee beside it ("+ 3% processing fee"), so this also returns
// the list price, worked out from that same amount - the two always agree
// with Stripe's total. If the amount isn't list + fee to the cent (e.g.
// the fee changed in Stripe but not here), list_formatted comes back null
// and the page shows the total instead. Any list-price metadata on the
// Stripe Price or Product is deliberately ignored (the Product's
// list_amount is out of date).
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

const SELF_SERVE_SLUGS = new Set(
  (Deno.env.get('SELF_SERVE_SLUGS') ?? '')
    .split(',')
    .map((slug) => slug.trim())
    .filter(Boolean),
)

// The processing fee built into every self-serve Stripe Price, as a
// percentage of the list price. A rate, not a price, so it can live here.
const PAYMENT_FEE_PERCENT = 3

// unit_amount / (1 + fee), only if it comes back to unit_amount exactly.
function listAmountFor(unitAmount: number): number | null {
  const list = Math.round(unitAmount / (1 + PAYMENT_FEE_PERCENT / 100))
  return Math.round(list * (1 + PAYMENT_FEE_PERCENT / 100)) === unitAmount ? list : null
}

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
  }).format(amount / 100)
}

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
    // products is readable by everyone (schema.sql: products_select_all),
    // so the anon key is all this lookup needs.
    const supabase = createClient(supabaseUrl, supabaseAnonKey)

    const { slug, trial } = await req.json()
    if (typeof slug !== 'string' || !slug) {
      return jsonResponse({ error: 'Missing slug.' }, 400)
    }
    // 200 with no price rather than an error status - "not for sale online"
    // is an ordinary answer here, and supabase-js logs non-2xx responses as
    // errors in the browser console.
    if (!SELF_SERVE_SLUGS.has(slug)) {
      return jsonResponse({ formatted: null, list_formatted: null, fee_percent: null })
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
    if (!price.unit_amount) {
      return jsonResponse({ error: 'No live price for this item.' }, 404)
    }

    const currency = price.currency.toUpperCase()
    const listAmount = listAmountFor(price.unit_amount)
    return jsonResponse({
      // The total charged, fee included.
      formatted: formatAmount(price.unit_amount, currency),
      list_formatted: listAmount === null ? null : formatAmount(listAmount, currency),
      fee_percent: listAmount === null ? null : PAYMENT_FEE_PERCENT,
      // The same, in the currency's smallest unit (cents), so the cart can
      // add several items up.
      amount: price.unit_amount,
      list_amount: listAmount,
      currency,
      pay_first: payFirstEnabled(trial === true),
    })
  } catch (err) {
    console.error('product-price error', err)
    return jsonResponse({ error: 'Could not look up this price.' }, 500)
  }
})
