<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { supabase } from '../lib/supabase'
import { safeRedirect } from '../lib/safeRedirect'
import { announceSignIn } from '../lib/signedInNotice'

// Where every sign-in, sign-up and change-email link in Supabase's emails
// lands (supabase/templates/): www.rathaglobal.com/auth/confirm, not a
// supabase.co address, so the link in the email is on the same domain as
// its sender, which mail filters look for.
//
//   /auth/confirm?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}
//
// It exchanges the token for a session (verifyOtp) and goes on to `next`:
// the address the site asked Supabase to return to (a Buy Now's
// /publications?buy=…, pay-first's /checkout/success?session_id=…, or
// wherever Log in was going). `next` comes last and isn't URL-encoded by
// Supabase, so it's read as everything after "next=".

const router = useRouter()
const state = ref<'working' | 'failed'>('working')
const retryPath = ref('/login')

const TYPES = ['email', 'signup', 'magiclink', 'email_change', 'invite', 'recovery'] as const
type LinkType = (typeof TYPES)[number]

// Same-site only: an absolute URL on rathaglobal.com becomes its path;
// anything else falls back to the account page.
function nextPath(raw: string | null): string {
  if (!raw) return '/account'
  let value = raw
  if (/^https?%3A/i.test(value)) {
    try {
      value = decodeURIComponent(value)
    } catch {
      return '/account'
    }
  }
  try {
    const url = new URL(value, window.location.origin)
    const sameSite =
      url.origin === window.location.origin || /(^|\.)rathaglobal\.com$/i.test(url.hostname)
    if (!sameSite) return '/account'
    return safeRedirect(url.pathname + url.search + url.hash, '/account')
  } catch {
    return '/account'
  }
}

onMounted(async () => {
  const search = window.location.search
  const params = new URLSearchParams(search)
  const at = search.indexOf('next=')
  const next = nextPath(at >= 0 ? search.slice(at + 'next='.length) : null)
  retryPath.value = `/login?redirect=${encodeURIComponent(next)}`

  const tokenHash = params.get('token_hash')
  const type = params.get('type') as LinkType | null
  if (!tokenHash || !type || !TYPES.includes(type)) {
    state.value = 'failed'
    return
  }

  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
  if (error) {
    state.value = 'failed'
    return
  }
  // "You're now signed in", except on the way to Stripe (a Buy Now's
  // ?buy=), where they leave the site straight away.
  if (!next.startsWith('/publications?buy=')) announceSignIn(data.user?.email ?? null)
  // replace: Back shouldn't return to a spent link.
  router.replace(next)
})
</script>

<template>
  <main class="page-content">
    <section class="auth-confirm" aria-labelledby="auth-confirm-title">
      <template v-if="state === 'working'">
        <span class="auth-confirm-spinner" aria-hidden="true" />
        <h1 id="auth-confirm-title" class="auth-confirm-title" role="status">Signing you in…</h1>
      </template>
      <template v-else>
        <h1 id="auth-confirm-title" class="auth-confirm-title">This Link Has Expired</h1>
        <p class="auth-confirm-note">
          Sign-in links work once and only for a short while. Ask for a new one and we'll email it
          to you straight away.
        </p>
        <RouterLink :to="retryPath" class="button auth-confirm-button">Get a New Link</RouterLink>
      </template>
    </section>
  </main>
</template>

<style scoped>
/* The same centred, single-message layout as the Publications page's
   "Taking you to checkout…". */
.auth-confirm {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  min-height: 60vh;
  padding: 4rem 1.5rem;
  text-align: center;
}

.auth-confirm-title {
  margin: 0;
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: clamp(1.6rem, 3vw, 2.2rem);
}

.auth-confirm-note {
  max-width: 28rem;
  margin: 0;
  color: var(--color-moss);
}

.auth-confirm-button {
  margin-top: 0.5rem;
}

.auth-confirm-spinner {
  width: 1.6rem;
  height: 1.6rem;
  border: 2px solid var(--rule);
  border-top-color: var(--color-terracotta);
  border-radius: 50%;
  animation: auth-confirm-spin 0.8s linear infinite;
}

@keyframes auth-confirm-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .auth-confirm-spinner {
    animation: none;
  }
}
</style>
