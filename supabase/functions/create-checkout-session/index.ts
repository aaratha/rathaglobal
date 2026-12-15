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
    // on one of those rows by mistake.
    if (product.tier !== 'professional' || !product.stripe_price_id) {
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
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price: product.stripe_price_id, quantity: 1 }],
      customer_email: user.email,
      client_reference_id: user.id,
      metadata: { user_id: user.id, product_id: product.id },
      payment_intent_data: { metadata: { user_id: user.id, product_id: product.id } },
      success_url: `${siteUrl}/products?checkout=success`,
      cancel_url: `${siteUrl}/products?checkout=cancelled`,
    })

    return jsonResponse({ url: session.url })
  } catch (err) {
    console.error('create-checkout-session error', err)
    return jsonResponse({ error: 'Could not start checkout.' }, 500)
  }
})
