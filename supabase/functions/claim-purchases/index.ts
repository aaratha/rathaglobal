// Deploy via `supabase functions deploy claim-purchases --no-verify-jwt`.
// JWT verification is off because the "check your email" page calls it
// signed out (status and resend below); a signed-in caller is still
// checked here, with supabase.auth.getUser(), before anything is claimed.
//
// Secrets it needs (already configured for the other Stripe functions):
//   STRIPE_SECRET_KEY - to refund items the account already owned
//   SITE_URL          - where the resent sign-in link lands
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are
// reserved - the Edge Functions runtime injects them.
//
// Pay-first checkout (supabase/pay-first-checkout.sql). Three uses:
//
// - Signed in, { session_id? }: claims every pending purchase for the
//   account's email - after a sign-in (useAuth) and from the thank-you
//   page the sign-in link lands on. Each becomes ordinary purchases rows
//   (bundles expanded, as in stripe-webhook), so license numbers, Your
//   Products, receipts and downloads work as for any purchase. An item the
//   account already owned is refunded in Stripe instead. With session_id,
//   the answer says what happened to that payment.
// - Signed out, { session_id, action: 'status' }: for /checkout/sent -
//   whether the payment has arrived, and the email (masked) the link went
//   to.
// - Signed out, { session_id, action: 'resend' }: sends the sign-in link
//   again, at most once a minute.
//
// Only an account that has proved it owns the email can claim: one
// signed in by an emailed link or by Google. Microsoft sign-in is left
// out, as a Microsoft account's email address isn't always verified.
import Stripe from 'npm:stripe@17'
import { createClient, type User } from 'npm:@supabase/supabase-js@2'
import { maskEmail, sendClaimLink } from '../_shared/payFirst.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2025-02-24.acacia',
})

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const supabaseAdmin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')

const RESEND_INTERVAL_MS = 60_000

interface PendingPurchase {
  id: string
  stripe_checkout_session_id: string
  stripe_payment_intent_id: string | null
  email: string
  license_name: string | null
  organization: string | null
  product_ids: string[]
  link_sent_at: string | null
  claimed_at: string | null
  claimed_by: string | null
  refunded_product_ids: string[]
  refunded_amount: number | null
  cancelled_at: string | null
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
  }).format(amount / 100)
}

// Signed in with something that proves the email: an emailed link (the
// "email" identity) or Google, for this same address.
function provesEmail(user: User): boolean {
  const email = user.email?.toLowerCase()
  if (!email || !user.email_confirmed_at) return false
  return (user.identities ?? []).some(
    (identity) =>
      (identity.provider === 'email' || identity.provider === 'google') &&
      String(identity.identity_data?.email ?? '').toLowerCase() === email,
  )
}

async function findBySession(sessionId: string) {
  const { data } = await supabaseAdmin
    .from('pending_purchases')
    .select('*')
    .eq('stripe_checkout_session_id', sessionId)
    .maybeSingle()
  return (data as PendingPurchase | null) ?? null
}

// Moves one pending purchase onto the account. Returns false if another
// request got to it first.
async function claimOne(pending: PendingPurchase, user: User): Promise<boolean> {
  // The claim itself, in one conditional update, so two requests at once
  // (the sign-in hook and the thank-you page) can't both grant it.
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from('pending_purchases')
    .update({ claimed_at: new Date().toISOString(), claimed_by: user.id })
    .eq('id', pending.id)
    .is('claimed_at', null)
    .is('cancelled_at', null)
    .select('id')
  if (claimError) throw claimError
  if (!claimed || claimed.length === 0) return false

  try {
    const { data: products, error: productError } = await supabaseAdmin
      .from('products')
      .select('id, name, tier, stripe_price_id')
      .in('id', pending.product_ids)
    if (productError) throw productError
    const eligible = (products ?? []).filter((p) => p.tier === 'professional' && p.stripe_price_id)

    // Already owned before this payment: refunded, not granted again.
    const { data: ownedRows, error: ownedError } = await supabaseAdmin
      .from('purchases')
      .select('product_id')
      .eq('user_id', user.id)
      .in(
        'product_id',
        eligible.map((p) => p.id),
      )
    if (ownedError) throw ownedError
    const owned = new Set((ownedRows ?? []).map((row) => row.product_id))
    const duplicates = eligible.filter((p) => owned.has(p.id))
    const toGrant = eligible.filter((p) => !owned.has(p.id))

    if (toGrant.length > 0) {
      // Bundle expansion, as in stripe-webhook's handleCheckoutCompleted.
      const grantIds = toGrant.map((p) => p.id)
      const { data: bundleItems } = await supabaseAdmin
        .from('bundle_items')
        .select('item_product_id')
        .in('bundle_product_id', grantIds)
      const productIds = [
        ...new Set([...grantIds, ...(bundleItems ?? []).map((row) => row.item_product_id)]),
      ]
      // ignoreDuplicates: an item of a bundle the account already had keeps
      // its existing row (and license number).
      const { error } = await supabaseAdmin.from('purchases').upsert(
        productIds.map((id) => ({
          user_id: user.id,
          product_id: id,
          stripe_checkout_session_id: pending.stripe_checkout_session_id,
          stripe_payment_intent_id: pending.stripe_payment_intent_id,
        })),
        { onConflict: 'user_id,product_id', ignoreDuplicates: true },
      )
      if (error) throw error
    }

    let refundedAmount: number | null = null
    if (duplicates.length > 0 && pending.stripe_payment_intent_id) {
      refundedAmount = await refundDuplicates(pending, duplicates, toGrant.length === 0)
    }

    // The checkout's license name and organization fill an empty profile
    // (a new account's sign-up details usually already have); an
    // existing name is kept.
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('full_name, company')
      .eq('id', user.id)
      .maybeSingle()
    const fill: Record<string, string> = {}
    if (!profile?.full_name?.trim() && pending.license_name) fill.full_name = pending.license_name
    if (!profile?.company?.trim() && pending.organization) fill.company = pending.organization
    if (Object.keys(fill).length > 0) {
      await supabaseAdmin.from('profiles').upsert({ id: user.id, ...fill })
    }

    await supabaseAdmin
      .from('pending_purchases')
      .update({
        refunded_product_ids: duplicates.map((p) => p.id),
        refunded_amount: refundedAmount,
      })
      .eq('id', pending.id)
    return true
  } catch (err) {
    // Lets the next sign-in try again rather than leaving it half done.
    // Purchases rows already written stay (they're keyed per user and
    // product, so a retry doesn't duplicate them).
    await supabaseAdmin
      .from('pending_purchases')
      .update({ claimed_at: null, claimed_by: null })
      .eq('id', pending.id)
    throw err
  }
}

// Refunds the line for each item the account already owned. All of them
// (nothing new bought): the whole payment. Idempotency keys keep a retry
// from refunding twice.
async function refundDuplicates(
  pending: PendingPurchase,
  duplicates: { id: string; stripe_price_id: string | null }[],
  wholePayment: boolean,
): Promise<number> {
  const paymentIntent = pending.stripe_payment_intent_id!
  if (wholePayment) {
    const refund = await stripe.refunds.create(
      { payment_intent: paymentIntent, reason: 'duplicate' },
      { idempotencyKey: `pay-first-claim-${pending.id}` },
    )
    return refund.amount
  }
  const lines = await stripe.checkout.sessions.listLineItems(pending.stripe_checkout_session_id, {
    limit: 100,
  })
  let total = 0
  for (const product of duplicates) {
    const line = lines.data.find((l) => l.price?.id === product.stripe_price_id)
    if (!line?.amount_total) continue
    const refund = await stripe.refunds.create(
      { payment_intent: paymentIntent, amount: line.amount_total, reason: 'duplicate' },
      { idempotencyKey: `pay-first-claim-${pending.id}-${product.id}` },
    )
    total += refund.amount
  }
  return total
}

// What happened to one payment, for the thank-you page.
async function outcomeFor(sessionId: string, userId: string) {
  const pending = await findBySession(sessionId)
  if (!pending) return { state: 'none' as const }
  if (pending.claimed_by !== userId) {
    // Claimed by another account, or not claimable by this one: say
    // nothing more about it.
    return { state: pending.claimed_at || pending.cancelled_at ? 'none' : 'unclaimed' } as const
  }
  let refunded: { names: string[]; amount: string | null } | null = null
  if (pending.refunded_product_ids.length > 0) {
    const { data: products } = await supabaseAdmin
      .from('products')
      .select('name')
      .in('id', pending.refunded_product_ids)
    let amount: string | null = null
    if (pending.refunded_amount && pending.stripe_payment_intent_id) {
      const intent = await stripe.paymentIntents.retrieve(pending.stripe_payment_intent_id)
      amount = formatAmount(pending.refunded_amount, intent.currency)
    }
    refunded = { names: (products ?? []).map((p) => p.name), amount }
  }
  return {
    state: 'claimed' as const,
    granted: pending.refunded_product_ids.length < pending.product_ids.length,
    refunded,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const sessionId =
      typeof body?.session_id === 'string' && body.session_id.startsWith('cs_')
        ? body.session_id
        : null

    const authHeader = req.headers.get('Authorization')
    let user: User | null = null
    if (authHeader) {
      const asCaller = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      })
      const { data } = await asCaller.auth.getUser()
      user = data?.user ?? null
    }

    // Signed out: the "check your email" page.
    if (!user) {
      if (!sessionId) return jsonResponse({ error: 'Not signed in.' }, 401)
      const pending = await findBySession(sessionId)
      if (!pending) return jsonResponse({ state: 'waiting' })
      if (pending.claimed_at) return jsonResponse({ state: 'claimed' })
      if (pending.cancelled_at) return jsonResponse({ state: 'cancelled' })
      if (body?.action === 'resend') {
        const last = pending.link_sent_at ? Date.parse(pending.link_sent_at) : 0
        if (Date.now() - last < RESEND_INTERVAL_MS) {
          return jsonResponse({
            state: 'pending',
            email_hint: maskEmail(pending.email),
            sent: false,
          })
        }
        const sent = await sendClaimLink({
          email: pending.email,
          sessionId,
          licenseName: pending.license_name,
          organization: pending.organization,
        })
        if (sent) {
          await supabaseAdmin
            .from('pending_purchases')
            .update({ link_sent_at: new Date().toISOString() })
            .eq('id', pending.id)
        }
        return jsonResponse({ state: 'pending', email_hint: maskEmail(pending.email), sent })
      }
      return jsonResponse({ state: 'pending', email_hint: maskEmail(pending.email) })
    }

    // Signed in: claim everything waiting for this email.
    let claimedCount = 0
    if (provesEmail(user)) {
      const { data: open, error } = await supabaseAdmin
        .from('pending_purchases')
        .select('*')
        .ilike(
          'email',
          user.email!.replace(/[\\%_]/g, (c) => `\\${c}`),
        )
        .is('claimed_at', null)
        .is('cancelled_at', null)
      // No such table yet (pay-first-checkout.sql not run): nothing to claim.
      if (error && !['42P01', 'PGRST205'].includes(error.code)) throw error
      for (const pending of (open ?? []) as PendingPurchase[]) {
        if (await claimOne(pending, user)) claimedCount += 1
      }
    }

    return jsonResponse({
      claimed: claimedCount,
      ...(sessionId ? { outcome: await outcomeFor(sessionId, user.id) } : {}),
    })
  } catch (err) {
    console.error('claim-purchases error', err)
    return jsonResponse({ error: 'Could not claim purchases.' }, 500)
  }
})
