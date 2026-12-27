import { ref } from 'vue'
import type { Session, SupabaseClient, User } from '@supabase/supabase-js'

// The Supabase client (the largest script on the site) loads on its own,
// after the first paint, rather than with the page: nothing on a public
// page waits for it, and the router guard awaits `ready` only on pages
// that need a sign-in. It starts loading as soon as the app does (init()
// below), so it's normally there long before anyone clicks.
let clientPromise: Promise<SupabaseClient> | null = null
function client() {
  return (clientPromise ??= import('../lib/supabase').then((m) => m.supabase))
}

const session = ref<Session | null>(null)
const user = ref<User | null>(null)
// Resolves once the initial session has been read from storage, so the
// router guard can wait for it instead of redirecting on a still-unknown
// auth state.
let readyResolve: () => void
const ready = new Promise<void>((resolve) => {
  readyResolve = resolve
})
let initialized = false

interface Profile {
  full_name: string | null
  company: string | null
  country: string | null
}

// Cached per signed-in user id, not re-fetched on every ensureProfileLoaded()
// call (the router guard calls it on every navigation) - cleared below
// whenever the signed-in user changes, so switching accounts in the same
// tab can't show a stale profile.
const profile = ref<Profile | null>(null)
let profileLoadedFor: string | null = null

// Surfaces an OAuth failure Supabase reports back via redirect query/hash
// params (e.g. signing in with a provider for an email that's already
// registered a different way) - there's no synchronous error to catch for
// this, since the browser navigates away to the provider and back. Read
// once at startup and the params stripped from the URL so a page refresh
// doesn't keep re-showing it.
const oauthError = ref('')

function consumeAuthErrorFromUrl() {
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const searchParams = new URLSearchParams(window.location.search)
  const description = hashParams.get('error_description') ?? searchParams.get('error_description')
  if (!description) return

  const message = description.replace(/\+/g, ' ')
  oauthError.value = /already (registered|exists|linked)/i.test(message)
    ? 'An account already exists for this email. Please log in using the method you originally signed up with (an emailed link or Google).'
    : message

  for (const params of [hashParams, searchParams]) {
    params.delete('error')
    params.delete('error_description')
    params.delete('error_code')
  }
  const newSearch = searchParams.toString()
  const newHash = hashParams.toString()
  window.history.replaceState(
    {},
    '',
    window.location.pathname + (newSearch ? `?${newSearch}` : '') + (newHash ? `#${newHash}` : ''),
  )
}

function setSession(next: Session | null) {
  const previousUserId = user.value?.id
  session.value = next
  user.value = next?.user ?? null
  if (user.value?.id !== previousUserId) {
    profile.value = null
    profileLoadedFor = null
  }
}

function init() {
  if (initialized) return
  initialized = true

  consumeAuthErrorFromUrl()

  client().then((supabase) => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      readyResolve()
    })

    supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'SIGNED_IN' && next) claimPendingPurchases(next.user.id)
    })
  })
}

// Pay-first checkout: a purchase paid for while signed out waits for
// whoever proves they own its email, so every sign-in asks claim-purchases
// to attach anything waiting - not just the sign-in link from the payment
// email. Once per account per page load; a failure (or the function not
// deployed yet) is ignored, as the thank-you page and the next sign-in
// ask again.
let claimedFor: string | null = null
function claimPendingPurchases(userId: string) {
  if (claimedFor === userId) return
  claimedFor = userId
  client()
    .then((supabase) => supabase.functions.invoke('claim-purchases', { body: {} }))
    .catch(() => {})
}

// The router guard awaits this before deciding whether to send a signed-in
// user to /complete-profile - cached so navigating between pages doesn't
// re-fetch it every time.
async function ensureProfileLoaded() {
  if (!user.value) {
    profile.value = null
    profileLoadedFor = null
    return
  }
  if (profileLoadedFor === user.value.id && profile.value) return

  const supabase = await client()
  const { data } = await supabase
    .from('profiles')
    .select('full_name, company, country')
    .eq('id', user.value.id)
    .maybeSingle()
  profile.value = data ?? { full_name: null, company: null, country: null }
  profileLoadedFor = user.value.id
}

// Whatever's still missing here is exactly what no auth method (the
// signup form's own fields, or an OAuth provider's metadata) already
// supplied - see handle_new_user() in schema.sql for how
// full_name/company/country get filled in at signup.
function isProfileComplete() {
  return Boolean(profile.value?.full_name && profile.value?.company && profile.value?.country)
}

// Upsert, not update - an update silently matches zero rows (no error)
// for a user whose profiles row is somehow missing despite
// handle_new_user(), which would make CompleteProfileView.vue's save
// look like it worked while actually persisting nothing.
async function updateProfile(fields: Partial<Profile>) {
  if (!user.value) throw new Error('Not signed in.')
  const supabase = await client()
  const { error } = await supabase.from('profiles').upsert({ id: user.value.id, ...fields })
  if (error) throw error
  profile.value = { full_name: null, company: null, country: null, ...profile.value, ...fields }
}

interface SignUpProfile {
  fullName: string
  company: string
  country: string
  marketingOptIn: boolean
}

// The only way to sign in or create an account by email now - there's no
// password left to get wrong, reuse, or have breached elsewhere, and
// nothing to reset. Sends Supabase's own Magic Link email template (no
// email-sending of our own to build).
//
// shouldCreateUser defaults to true for Signup's "Create account"; Login
// passes false so a mistyped email there can't silently register a
// brand-new account instead of signing in to an existing one.
//
// profile is only meaningful (and only ever passed) on the signup path -
// fullName/company/country land in raw_user_meta_data, which
// handle_new_user() (schema.sql) reads into the new profiles row. This is
// the one-time lead-capture step that gates every product, free or paid,
// behind having an account at all (see ProductsView.vue). A first-time
// magic-link user who skipped signup and went straight to Login still
// lands on /complete-profile via the router guard, same as anyone else
// missing those fields.
async function signInWithMagicLink(
  email: string,
  redirectTo?: string,
  shouldCreateUser = true,
  profile?: SignUpProfile,
) {
  const supabase = await client()
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser,
      ...(redirectTo
        ? { emailRedirectTo: new URL(redirectTo, window.location.origin).toString() }
        : {}),
      ...(profile
        ? {
            data: {
              full_name: profile.fullName,
              company: profile.company,
              country: profile.country,
              marketing_opt_in: profile.marketingOptIn,
            },
          }
        : {}),
    },
  })
  if (error) throw error
}

async function signOut() {
  const supabase = await client()
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export type OAuthProvider = 'google' | 'azure'

// Redirects to the provider's consent screen and back - there's no
// client-side result to await, since the browser navigates away.
async function signInWithOAuth(provider: OAuthProvider, redirectTo: string) {
  const supabase = await client()
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: new URL(redirectTo, window.location.origin).toString() },
  })
  if (error) throw error
}

init()

export function useAuth() {
  return {
    session,
    user,
    ready,
    profile,
    oauthError,
    ensureProfileLoaded,
    isProfileComplete,
    updateProfile,
    signInWithMagicLink,
    signInWithOAuth,
    signOut,
  }
}
