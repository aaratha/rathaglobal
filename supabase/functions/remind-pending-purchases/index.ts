// Deploy via `supabase functions deploy remind-pending-purchases --no-verify-jwt`.
// Called once a day by the pg_cron job in supabase/pay-first-checkout.sql
// (part 2), not by the site. JWT verification is off; the
// x-reminder-secret header is this endpoint's authentication instead.
//
// Secrets it needs:
//   REMINDER_SECRET - a long random string, also stored in Vault for the
//                     cron job (pay-first-checkout.sql, part 2)
//   SITE_URL        - where the sign-in link lands (already set)
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are
// reserved - the Edge Functions runtime injects them.
//
// Pay-first checkout: anyone who paid three or more days ago and still
// hasn't opened their sign-in link gets it once more. One reminder each;
// refunds for buyers who never claim stay manual (Stripe Dashboard).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendClaimLink } from '../_shared/payFirst.ts'

const REMIND_AFTER_DAYS = 3
// A run sends at most this many, to stay well inside the email limits.
const BATCH = 25

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

// Constant-time, so the secret can't be guessed a character at a time.
function sameSecret(given: string, expected: string) {
  if (!expected || given.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

Deno.serve(async (req) => {
  if (
    !sameSecret(req.headers.get('x-reminder-secret') ?? '', Deno.env.get('REMINDER_SECRET') ?? '')
  ) {
    return new Response('Forbidden.', { status: 403 })
  }

  try {
    const before = new Date(Date.now() - REMIND_AFTER_DAYS * 24 * 60 * 60 * 1000).toISOString()
    const { data: due, error } = await supabaseAdmin
      .from('pending_purchases')
      .select('id, stripe_checkout_session_id, email, license_name, organization')
      .is('claimed_at', null)
      .is('cancelled_at', null)
      .is('reminded_at', null)
      .lt('created_at', before)
      .order('created_at')
      .limit(BATCH)
    if (error) throw error

    let sent = 0
    for (const row of due ?? []) {
      const ok = await sendClaimLink({
        email: row.email,
        sessionId: row.stripe_checkout_session_id,
        licenseName: row.license_name,
        organization: row.organization,
      })
      if (!ok) continue
      sent += 1
      const now = new Date().toISOString()
      await supabaseAdmin
        .from('pending_purchases')
        .update({ reminded_at: now, link_sent_at: now })
        .eq('id', row.id)
    }

    return new Response(JSON.stringify({ due: due?.length ?? 0, sent }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('remind-pending-purchases error', err)
    return new Response('Internal error.', { status: 500 })
  }
})
