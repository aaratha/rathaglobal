// Shared by stripe-webhook, claim-purchases and remind-pending-purchases
// for pay-first checkout (see supabase/pay-first-checkout.sql).
import { createClient } from 'npm:@supabase/supabase-js@2'

// The PAY_FIRST_CHECKOUT secret:
//   "on"    - every signed-out buyer pays first.
//   "trial" - only a visitor who opened the site with ?try=pay-first (the
//             browser then sends trial: true); everyone else signs up
//             first, as before. For trying the flow on the live site
//             without customers meeting it.
//   unset / anything else - off: signed-out buyers sign up first.
export function payFirstEnabled(trial = false): boolean {
  const mode = (Deno.env.get('PAY_FIRST_CHECKOUT') ?? '').trim().toLowerCase()
  return mode === 'on' || (mode === 'trial' && trial === true)
}

const siteUrl = Deno.env.get('SITE_URL') ?? 'http://localhost:5173'

// Where the sign-in link lands: the thank-you page for that payment,
// which claims it and hands over the download.
export function claimPageUrl(sessionId: string) {
  return `${siteUrl}/checkout/success?session_id=${encodeURIComponent(sessionId)}`
}

// Sends Supabase's own sign-in email (the Magic Link template, or Confirm
// Signup for an email with no account yet), the same as the site's Log in
// and Sign up pages do. Called with the public anon key, exactly as the
// browser would: Supabase applies its usual email rate limits, and the
// call reveals nothing about whether the email already has an account.
// For a new account, full_name and company go along as sign-up details
// (handle_new_user in schema.sql reads them into the profile); an
// existing account's profile is left as it is.
export async function sendClaimLink(opts: {
  email: string
  sessionId: string
  licenseName: string | null
  organization: string | null
}): Promise<boolean> {
  const anon = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_ANON_KEY') ?? '',
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const data: Record<string, string> = {}
  if (opts.licenseName) data.full_name = opts.licenseName
  if (opts.organization) data.company = opts.organization
  const { error } = await anon.auth.signInWithOtp({
    email: opts.email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: claimPageUrl(opts.sessionId),
      data,
    },
  })
  if (error) {
    console.error('pay-first: sign-in link not sent', opts.sessionId, error.message)
    return false
  }
  return true
}

// "j•••@example.com": enough for the buyer to recognise their address on
// the "check your email" page, without spelling it out.
export function maskEmail(email: string) {
  const [local, domain] = email.split('@')
  if (!local || !domain) return '•••'
  return `${local[0]}•••@${domain}`
}

// The Checkout Session's custom field values, by key.
export function customField(
  fields: { key: string; text?: { value?: string | null } | null }[] | null | undefined,
  key: string,
): string | null {
  const value = fields?.find((f) => f.key === key)?.text?.value?.trim()
  return value ? value : null
}
