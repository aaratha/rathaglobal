<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuth, type OAuthProvider } from '../composables/useAuth'

const route = useRoute()
const router = useRouter()
const { signIn, signInWithMagicLink, signInWithOAuth, oauthError } = useAuth()

// Carries whatever page the user was trying to reach (set by the
// requiresAuth router guard, or by a page like ProductsView/InviteClaimView
// linking here directly) through to Signup/Forgot-password too, so
// bouncing between those pages before finishing one doesn't lose it - the
// param only ever needs to survive until one of signIn/signUp/magic
// link/OAuth actually succeeds.
const authLinkQuery = computed(() =>
  typeof route.query.redirect === 'string' ? { redirect: route.query.redirect } : {},
)

const email = ref('')
const password = ref('')
// Consumed once here rather than read reactively, so navigating away and
// back within the same session doesn't keep re-showing a stale error.
const error = ref(oauthError.value)
oauthError.value = ''
const submitting = ref(false)
const oauthPending = ref<OAuthProvider | null>(null)
const magicLinkPending = ref(false)
const magicLinkSent = ref(false)

const redirectPath = typeof route.query.redirect === 'string' ? route.query.redirect : '/account'

async function onSubmit() {
  error.value = ''
  submitting.value = true
  try {
    await signIn(email.value, password.value)
    router.push(redirectPath)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not log in.'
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

// Reuses whatever's already typed into the email field above rather than
// asking for it twice - false here (unlike SignupView's true) so a
// mistyped email on the login page can't silently register a new account.
async function onMagicLink() {
  if (!email.value) {
    error.value = 'Enter your email above first.'
    return
  }
  error.value = ''
  magicLinkPending.value = true
  try {
    await signInWithMagicLink(email.value, redirectPath, false)
    magicLinkSent.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not send the magic link.'
  } finally {
    magicLinkPending.value = false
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

        <form class="auth-form" @submit.prevent="onSubmit">
          <label for="login-email">Email</label>
          <input id="login-email" v-model="email" type="email" required autocomplete="email" />

          <label for="login-password">Password</label>
          <input
            id="login-password"
            v-model="password"
            type="password"
            required
            autocomplete="current-password"
          />

          <p v-if="error" class="form-error" role="alert">{{ error }}</p>

          <button type="submit" class="button auth-submit" :disabled="submitting">
            {{ submitting ? 'Logging in…' : 'Log in' }}
          </button>

          <p v-if="magicLinkSent" class="magic-link-sent">
            Check <strong>{{ email }}</strong> for a link to log in.
          </p>
          <button
            v-else
            type="button"
            class="link-button"
            :disabled="magicLinkPending"
            @click="onMagicLink"
          >
            {{ magicLinkPending ? 'Sending…' : 'Or email me a magic link instead' }}
          </button>
        </form>

        <p class="auth-switch">
          <RouterLink :to="{ path: '/forgot-password', query: authLinkQuery }"
            >Forgot your password?</RouterLink
          >
        </p>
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

.link-button {
  align-self: flex-start;
  margin-top: 0.85rem;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-terracotta);
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}

.link-button:hover,
.link-button:focus-visible {
  color: var(--color-brass);
}

.link-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.magic-link-sent {
  margin-top: 0.85rem;
  font-size: 0.9rem;
  color: var(--color-moss);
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
