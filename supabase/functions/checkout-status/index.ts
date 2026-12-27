// Deploy via `supabase functions deploy checkout-status`.
// Secrets it needs (already configured - Edge Functions -> Secrets):
//   STRIPE_SECRET_KEY - same Stripe secret key as the other Stripe functions
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are reserved - the Edge
// Functions runtime injects them automatically.
//
// The thank-you page (CheckoutSuccessView.vue) for someone who paid
// without being signed in - pay-first checkout, see GUEST_CHECKOUT in
// create-checkout-session. A signed-in buyer's page reads their own
// purchases rows directly; a guest has no session to read them with, so
// the page asks here instead, with the Checkout Session id Stripe put in
// its return URL.
//
// That id is the only thing the caller has, so it is all this answers
// about, and only for a session create-checkout-session started as a
// guest one. It is long, random, and only ever in the payer's own return
// URL. What it gets back: what the payment bought and the license numbers
// (the purchases rows carrying this session's id), and the email address
// and name the payer typed at Stripe themselves, read back from Stripe.
// Nothing is ever read from the account's own profile or email, so it
// makes no difference what the account holds or how it changes later.
// When the email already had an account before this payment (account:
// 'existing'), the page tells the buyer to sign in instead of offering the
// download (download-product refuses it too).
//
// What it does tell a payer about someone else's address: that the address
// has an account (account: 'existing'), and, by already_owned, that the
// account already has what they just paid for. Both cost a real card
// payment to learn, and the second a request to us for the refund. It is
// the price of telling a buyer who paid twice that they did.
//
// States:
//   ready         - the purchases rows are there (items, account, ...)
//   waiting       - paid, stripe-webhook hasn't written the rows yet
//   already_owned - paid, but the email's account already had everything
//                   in this payment, so nothing was granted (a duplicate
//                   payment; needs a refund by hand)
//   sign_in       - not a guest session: the buyer has an account and the
//                   page should have them sign in
//   missing       - no such paid session
//
// Open to signed-out visitors, so it doesn't check who's calling. Keep
// JWT verification on when deploying: supabase-js sends the public anon
// key when nobody is signed in, which passes it.
import Stripe from 'npm:stripe@17'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2025-02-24.acacia',
})

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

// The same two values as download-product: the app_metadata key
// stripe-webhook sets on an account a guest payment created, and how long
// after the payment the Checkout Session id alone still gets the download.
const CREATED_BY_CHECKOUT = 'created_by_checkout'
const GUEST_DOWNLOAD_HOURS = 24

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

interface PurchaseRow {
  user_id: string | null
  license_number: string | null
  purchased_at: string
  products: { id: string; slug: string; name: string; storage_path: string | null } | null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const { session_id: sessionId } = await req.json()
    if (typeof sessionId !== 'string' || !/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) {
      return jsonResponse({ state: 'missing' })
    }

    let session: Stripe.Checkout.Session
    try {
      session = await stripe.checkout.sessions.retrieve(sessionId)
    } catch (err) {
      // No such session. Anything else (Stripe unreachable, say) is an
      // error, so the page asks again instead of giving up.
      if (err instanceof Stripe.errors.StripeInvalidRequestError) {
        return jsonResponse({ state: 'missing' })
      }
      throw err
    }
    if (session.payment_status !== 'paid') return jsonResponse({ state: 'missing' })
    if (session.metadata?.guest !== '1') return jsonResponse({ state: 'sign_in' })

    // As typed at Stripe - never the account's own email or name.
    const email = session.customer_details?.email?.trim().toLowerCase() || null
    const licensee =
      session.custom_fields?.find((field) => field.key === 'licensee')?.text?.value?.trim() ||
      session.customer_details?.name?.trim() ||
      null

    const { data, error } = await supabaseAdmin
      .from('purchases')
      .select('user_id, license_number, purchased_at, products ( id, slug, name, storage_path )')
      .eq('stripe_checkout_session_id', sessionId)
    if (error) throw error
    const rows = ((data ?? []) as unknown as PurchaseRow[]).filter((row) => row.products)

    if (rows.length > 0) {
      const userId = rows[0]!.user_id
      // The account has been deleted since: nothing left to hand over.
      if (!userId) return jsonResponse({ state: 'sign_in' })
      const { data: userData, error: userError } =
        await supabaseAdmin.auth.admin.getUserById(userId)
      if (userError || !userData.user) throw userError ?? new Error('no user for purchase')
      const user = userData.user

      const createdHere = user.app_metadata?.[CREATED_BY_CHECKOUT] === sessionId
      const fresh = rows.every(
        (row) => Date.now() - Date.parse(row.purchased_at) < GUEST_DOWNLOAD_HOURS * 3_600_000,
      )

      return jsonResponse({
        state: 'ready',
        account: createdHere ? 'new' : 'existing',
        email,
        // The existing account's own name is what its copy carries, and
        // isn't this caller's to see.
        licensee: createdHere ? licensee : null,
        // The same three conditions as guestLicense in download-product.
        can_download: createdHere && fresh && !user.last_sign_in_at,
        items: rows.map((row) => ({ ...row.products!, license_number: row.license_number })),
      })
    }

    // No rows: the webhook hasn't run yet, or it ran and found nothing to
    // grant because the email's account already had it all.
    const productIds = (session.metadata?.product_ids ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
    if (email && productIds.length > 0) {
      const { data: existingId } = await supabaseAdmin.rpc('user_id_for_email', { p_email: email })
      if (existingId) {
        const { data: owned } = await supabaseAdmin
          .from('purchases')
          .select('product_id, stripe_checkout_session_id, products ( name )')
          .eq('user_id', existingId)
          .in('product_id', productIds)
        // Rows from this very payment don't count: the webhook may have
        // written them since the lookup above.
        const ownedRows = (
          (owned ?? []) as unknown as {
            product_id: string
            stripe_checkout_session_id: string | null
            products: { name: string } | null
          }[]
        ).filter((row) => row.stripe_checkout_session_id !== sessionId)
        if (ownedRows.length === productIds.length) {
          return jsonResponse({
            state: 'already_owned',
            email,
            names: ownedRows.flatMap((row) => (row.products ? [row.products.name] : [])),
          })
        }
      }
    }

    return jsonResponse({ state: 'waiting', email })
  } catch (err) {
    console.error('checkout-status error', err)
    return jsonResponse({ error: 'Could not look up this checkout.' }, 500)
  }
})
