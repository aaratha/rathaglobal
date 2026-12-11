<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuth, type OAuthProvider } from '../composables/useAuth'

const route = useRoute()
const router = useRouter()
const { signUp, signInWithMagicLink, signInWithOAuth, oauthError } = useAuth()

const redirectPath = typeof route.query.redirect === 'string' ? route.query.redirect : '/account'
// Forwarded to the "Log in" link so switching pages before finishing
// either one doesn't lose where the user was trying to go.
const authLinkQuery = computed(() =>
  typeof route.query.redirect === 'string' ? { redirect: route.query.redirect } : {},
)

const fullName = ref('')
const email = ref('')
const company = ref('')
const country = ref('')
const password = ref('')
// Consumed once here rather than read reactively, so navigating away and
// back within the same session doesn't keep re-showing a stale error.
const error = ref(oauthError.value)
oauthError.value = ''
const submitting = ref(false)
const confirmationSent = ref(false)
const oauthPending = ref<OAuthProvider | null>(null)
const magicLinkPending = ref(false)
const magicLinkSent = ref(false)

async function onSubmit() {
  error.value = ''
  submitting.value = true
  try {
    const data = await signUp(
      email.value,
      password.value,
      { fullName: fullName.value, company: company.value, country: country.value },
      redirectPath,
    )
    // Supabase deliberately returns a user-shaped object with no error
    // for an email that's already registered (to avoid leaking which
    // emails exist) - an empty identities array is the one way to tell
    // the two apart, since a genuinely new signup always has at least
    // one (the email identity itself).
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      error.value =
        'An account already exists for this email. Please log in using the method you originally signed up with.'
    } else if (data.session) {
      router.push(redirectPath)
    } else {
      confirmationSent.value = true
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not create account.'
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
    error.value = e instanceof Error ? e.message : 'Could not create account.'
    oauthPending.value = null
  }
}

// Reuses whatever's already typed into the email field above - true here
// (unlike LoginView's false) since this page's whole point is creating an
// account. A first-time magic-link signup skips full_name/company/country
// entirely; the router guard sends them to /complete-profile for those
// the moment they try to reach anything gated.
async function onMagicLink() {
  if (!email.value) {
    error.value = 'Enter your email above first.'
    return
  }
  error.value = ''
  magicLinkPending.value = true
  try {
    await signInWithMagicLink(email.value, redirectPath, true)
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
    <section aria-labelledby="signup-title">
      <div class="content-container">
        <p class="eyebrow">Account</p>
        <h1 id="signup-title">Create an account</h1>

        <template v-if="confirmationSent">
          <p>
            Check <strong>{{ email }}</strong> for a confirmation link to finish creating your
            account.
          </p>
        </template>

        <template v-else>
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
            <label for="signup-name">Full name</label>
            <input id="signup-name" v-model="fullName" type="text" required autocomplete="name" />

            <label for="signup-email">Email</label>
            <input id="signup-email" v-model="email" type="email" required autocomplete="email" />

            <label for="signup-company">Company</label>
            <input
              id="signup-company"
              v-model="company"
              type="text"
              required
              autocomplete="organization"
            />

            <label for="signup-country">Country</label>
            <input
              id="signup-country"
              v-model="country"
              type="text"
              required
              autocomplete="country-name"
            />

            <label for="signup-password">Password</label>
            <input
              id="signup-password"
              v-model="password"
              type="password"
              required
              minlength="6"
              autocomplete="new-password"
            />

            <p v-if="error" class="form-error" role="alert">{{ error }}</p>

            <button type="submit" class="button auth-submit" :disabled="submitting">
              {{ submitting ? 'Creating account…' : 'Create account' }}
            </button>

            <p v-if="magicLinkSent" class="magic-link-sent">
              Check <strong>{{ email }}</strong> for a link to finish creating your account.
            </p>
            <button
              v-else
              type="button"
              class="link-button"
              :disabled="magicLinkPending"
              @click="onMagicLink"
            >
              {{ magicLinkPending ? 'Sending…' : 'Or sign up with a magic link instead' }}
            </button>
          </form>

          <p class="auth-switch">
            Already have an account?
            <RouterLink :to="{ path: '/login', query: authLinkQuery }">Log in</RouterLink>
          </p>
        </template>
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

#signup-title {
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
