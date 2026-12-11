import { ref } from 'vue'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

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
    ? 'An account already exists for this email. Please log in using the method you originally signed up with (email and password, Google, or Microsoft).'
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

  supabase.auth.getSession().then(({ data }) => {
    setSession(data.session)
    readyResolve()
  })

  supabase.auth.onAuthStateChange((_event, next) => {
    setSession(next)
  })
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

  const { data } = await supabase
    .from('profiles')
    .select('full_name, company, country')
    .eq('id', user.value.id)
    .maybeSingle()
  profile.value = data ?? { full_name: null, company: null, country: null }
  profileLoadedFor = user.value.id
}

// Whatever's still missing here is exactly what no auth method (password
// signup's own form, or an OAuth provider's metadata) already supplied -
// see handle_new_user() in schema.sql for how full_name/company/country
// get filled in at signup.
function isProfileComplete() {
  return Boolean(profile.value?.full_name && profile.value?.company && profile.value?.country)
}

async function updateProfile(fields: Partial<Profile>) {
  if (!user.value) throw new Error('Not signed in.')
  const { error } = await supabase.from('profiles').update(fields).eq('id', user.value.id)
  if (error) throw error
  profile.value = { full_name: null, company: null, country: null, ...profile.value, ...fields }
}

interface SignUpProfile {
  fullName: string
  company: string
  country: string
}

// fullName/company/country land in raw_user_meta_data, which
// handle_new_user() (schema.sql) reads into the new profiles row - this is
// the one-time lead-capture step that gates every product, free or paid,
// behind having an account at all (see ProductsView.vue).
async function signUp(
  email: string,
  password: string,
  profile: SignUpProfile,
  redirectTo?: string,
) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      ...(redirectTo
        ? { emailRedirectTo: new URL(redirectTo, window.location.origin).toString() }
        : {}),
      data: {
        full_name: profile.fullName,
        company: profile.company,
        country: profile.country,
      },
    },
  })
  if (error) throw error
  return data
}

async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

// Sends Supabase's own Magic Link email template (same mechanism as the
// Confirm Signup / Reset Password emails already used elsewhere here) -
// no email-sending of our own to build. shouldCreateUser defaults to true
// for the signup page's "sign up with a magic link instead"; LoginView
// passes false so a mistyped email on the login page can't silently
// register a brand-new account. A first-time magic-link user who skipped
// the signup form still lands on /complete-profile via the router guard,
// same as anyone else missing full_name/company/country.
async function signInWithMagicLink(
  email: string,
  redirectTo?: string,
  shouldCreateUser = true,
) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser,
      ...(redirectTo
        ? { emailRedirectTo: new URL(redirectTo, window.location.origin).toString() }
        : {}),
    },
  })
  if (error) throw error
}

async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

async function resetPasswordForEmail(email: string, redirectTo: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: new URL(redirectTo, window.location.origin).toString(),
  })
  if (error) throw error
}

// Only works while the user is in the short-lived "recovery" session that
// Supabase establishes from the reset-password email link - see
// ResetPasswordView, which relies on `ready` (above) to pick that session up
// the same way it picks up a normal one.
async function updatePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

export type OAuthProvider = 'google' | 'azure'

// Redirects to the provider's consent screen and back - there's no
// client-side result to await, since the browser navigates away.
async function signInWithOAuth(provider: OAuthProvider, redirectTo: string) {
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
    signUp,
    signIn,
    signInWithMagicLink,
    signInWithOAuth,
    signOut,
    resetPasswordForEmail,
    updatePassword,
  }
}
