// Deploy via the Supabase Dashboard: Edge Functions -> Deploy a new function
// -> name it "create-checkout-session" -> paste this file's contents.
// Secrets it needs (Edge Functions -> Secrets in the dashboard):
//   STRIPE_SECRET_KEY     - Stripe secret key (sk_...)
//   SITE_URL              - e.g. https://rathaglobal.com (defaults below to
//                           the local Vite dev server if unset)
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
//
// Called from ProductsView.vue's checkoutCart() via
// supabase.functions.invoke('create-checkout-session', { body: { productIds } }),
// which forwards the signed-in user's JWT as the Authorization header
// automatically. productIds is the cart's contents - one Stripe Checkout
// Session covers the whole cart, not one session per item.
import Stripe from 'npm:stripe@17'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Kept to a single file (no shared _shared/cors.ts import) so this pastes
// directly into the dashboard's one-file-per-function editor. Wildcard is
// fine here: these headers only ever decorate this function's response (a
// short-lived Stripe redirect URL), never a credentialed request, so
// there's nothing a third-party origin could steal by reading it.
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-06-20',
})

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const siteUrl = Deno.env.get('SITE_URL') ?? 'http://localhost:5173'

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
    const token = authHeader.replace('Bearer ', '')

    // Scoped to the caller's own JWT, forwarded by supabase.functions.invoke -
    // every query below runs as this user, so RLS (not this function)
    // decides what they can actually read, same as the browser client.
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: userData, error: userError } = await supabase.auth.getUser(token)
    if (userError || !userData.user) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }
    const user = userData.user

    const { productIds } = await req.json()
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return jsonResponse({ error: 'Missing productIds.' }, 400)
    }
    if (!productIds.every((id) => typeof id === 'string' && id)) {
      return jsonResponse({ error: 'Invalid productIds.' }, 400)
    }
    // Dedupe - one of each is all one person needs, and it keeps every
    // array below lined up 1:1 with the Stripe line items we'll build.
    const uniqueProductIds = [...new Set(productIds)] as string[]

    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, name')
      .in('id', uniqueProductIds)
    if (productsError || products.length !== uniqueProductIds.length) {
      return jsonResponse({ error: 'One or more products were not found.' }, 404)
    }

    // No price row means contact-only (Enterprise, etc.) - not self-serve,
    // regardless of what the client sent. Every id in the cart must have
    // one, or the whole checkout is rejected rather than silently dropping
    // an item the person thought they were buying.
    const { data: priceRows, error: pricesError } = await supabase
      .from('product_prices')
      .select('product_id, price_cents')
      .in('product_id', uniqueProductIds)
    if (pricesError || priceRows.length !== uniqueProductIds.length) {
      return jsonResponse(
        { error: 'One or more items in your cart are not available for self-serve purchase.' },
        400,
      )
    }
    const priceByProductId = new Map(priceRows.map((row) => [row.product_id, row.price_cents]))

    const { data: existingPurchases } = await supabase
      .from('purchases')
      .select('product_id')
      .eq('user_id', user.id)
      .in('product_id', uniqueProductIds)
    if (existingPurchases && existingPurchases.length > 0) {
      return jsonResponse({ error: 'You already own one or more items in your cart.' }, 400)
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: user.email,
      client_reference_id: user.id,
      // The webhook (stripe-webhook/index.ts) reads these back to know who
      // bought what - Stripe, not this function, is what fulfillment
      // trusts, so the identifying ids travel with the session itself.
      // Metadata values are strings, so the id list is comma-joined (well
      // under Stripe's 500-character-per-value limit for a cart this
      // size) and split back apart in the webhook.
      metadata: { user_id: user.id, product_ids: uniqueProductIds.join(',') },
      line_items: products.map((product) => ({
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: priceByProductId.get(product.id)!,
          product_data: { name: product.name },
        },
      })),
      success_url: `${siteUrl}/products?checkout=success`,
      cancel_url: `${siteUrl}/products?checkout=cancelled`,
    })

    return jsonResponse({ url: session.url })
  } catch (err) {
    console.error('create-checkout-session error', err)
    return jsonResponse({ error: 'Could not start checkout.' }, 500)
  }
})
