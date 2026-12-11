<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuth, type OAuthProvider } from '../composables/useAuth'

const route = useRoute()
const { signInWithMagicLink, signInWithOAuth, oauthError } = useAuth()

// Carries whatever page the user was trying to reach (set by the
// requiresAuth router guard, or by a page like ProductsView/InviteClaimView
// linking here directly) through to Signup too, so bouncing between those
// pages before finishing one doesn't lose it - the param only ever needs
// to survive until magic link or OAuth actually succeeds.
const authLinkQuery = computed(() =>
  typeof route.query.redirect === 'string' ? { redirect: route.query.redirect } : {},
)

const email = ref('')
// Consumed once here rather than read reactively, so navigating away and
// back within the same session doesn't keep re-showing a stale error.
const error = ref(oauthError.value)
oauthError.value = ''
const submitting = ref(false)
const magicLinkSent = ref(false)
const oauthPending = ref<OAuthProvider | null>(null)

const redirectPath = typeof route.query.redirect === 'string' ? route.query.redirect : '/account'

// false (unlike SignupView's true) so a mistyped email on the login page
// can't silently register a brand-new account instead of signing in to
// an existing one.
async function onSubmit() {
  error.value = ''
  submitting.value = true
  try {
    await signInWithMagicLink(email.value, redirectPath, false)
    magicLinkSent.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not send the magic link.'
  } finally {
    submitting.value = false
  }
}

async function onOAuth(provider: OAuthProvider) {
  error.value = ''
  oauthPending.value = provider
  try {
    await signInWithOAuth(provider, redirectPath)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not log in.'
    oauthPending.value = null
  }
}
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="login-title">
      <div class="content-container">
        <p class="eyebrow">Account</p>
        <h1 id="login-title">Log in</h1>

        <div class="oauth-buttons">
          <button
            type="button"
            class="button oauth-button"
            :disabled="oauthPending !== null"
            @click="onOAuth('google')"
          >
            {{ oauthPending === 'google' ? 'Redirecting…' : 'Continue with Google' }}
          </button>
          <button
            type="button"
            class="button oauth-button"
            :disabled="oauthPending !== null"
            @click="onOAuth('azure')"
          >
            {{ oauthPending === 'azure' ? 'Redirecting…' : 'Continue with Microsoft' }}
          </button>
        </div>

        <p class="auth-divider"><span>or</span></p>

        <template v-if="magicLinkSent">
          <p>Check <strong>{{ email }}</strong> for a link to log in.</p>
        </template>
        <form v-else class="auth-form" @submit.prevent="onSubmit">
          <label for="login-email">Email</label>
          <input id="login-email" v-model="email" type="email" required autocomplete="email" />

          <p v-if="error" class="form-error" role="alert">{{ error }}</p>

          <button type="submit" class="button auth-submit" :disabled="submitting">
            {{ submitting ? 'Sending…' : 'Email me a magic link' }}
          </button>
        </form>

        <p class="auth-switch">
          Don't have an account?
          <RouterLink :to="{ path: '/signup', query: authLinkQuery }">Create one</RouterLink>
        </p>
      </div>
    </section>
  </main>
</template>

<style scoped>
section {
  padding-top: 1.1rem;
  padding-bottom: 1.1rem;
}

/* Global `section` (App.vue) reserves an asymmetric 20%/10% left/right
   gutter for the homepage's vine graphic - swap in a symmetric one here so
   .content-container's auto margins actually center it on the page. */
@media (min-width: 641px) {
  section {
    padding-left: 3%;
    padding-right: 3%;
  }
}

.content-container {
  max-width: 28rem;
  margin: 0 auto;
}

#login-title {
  margin-bottom: 1.5rem;
}

.oauth-buttons {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.oauth-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

.auth-divider {
  position: relative;
  margin: 1.5rem 0;
  text-align: center;
  color: var(--color-moss);
  font-size: 0.85rem;
}

.auth-divider::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 0;
  right: 0;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
}

.auth-divider span {
  position: relative;
  padding: 0 0.75rem;
  background: var(--color-paper);
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.auth-form label {
  margin-top: 0.75rem;
  font-size: 0.9rem;
  color: var(--color-moss);
}

.auth-form input {
  padding: 0.6rem 0.75rem;
  border: 1px solid rgba(168, 137, 88, 0.35);
  border-radius: 0;
  background: var(--color-paper);
  color: var(--color-ink);
  font: inherit;
}

.auth-form input:focus-visible {
  outline: 2px solid var(--color-terracotta);
  outline-offset: 1px;
}

.auth-submit {
  margin-top: 1.25rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
}

.auth-submit:hover,
.auth-submit:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
}

.auth-submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

.form-error {
  margin: 0.75rem 0 0;
  color: var(--color-terracotta);
  font-size: 0.9rem;
}

.auth-switch {
  margin-top: 1.5rem;
  font-size: 0.9rem;
}
</style>
