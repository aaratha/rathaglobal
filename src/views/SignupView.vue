<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useAuth, type OAuthProvider } from '../composables/useAuth'
import { safeRedirect } from '../lib/safeRedirect'
import CountryInput from '../components/country-input.vue'
import ResendLink from '../components/resend-link.vue'
import { resendResult } from '../lib/resendResult'

const route = useRoute()
const { signInWithMagicLink, signInWithOAuth, oauthError } = useAuth()

// Defaults to /publications (not /account, unlike Login) - creating an
// account is how someone gets to the free report and Professional
// checkout in the first place, so that's where a plain /signup visit
// should land once it's done.
const redirectPath = safeRedirect(route.query.redirect, '/publications')
// Forwarded to the "Log in" link so switching pages before finishing
// either one doesn't lose where the user was trying to go.
// Sent here by Buy Now on Publications (see signupToBuy there).
const forPurchase = redirectPath.startsWith('/publications?buy=')
const authLinkQuery = computed(() =>
  safeRedirect(route.query.redirect, '') ? { redirect: redirectPath } : {},
)

const fullName = ref('')
const email = ref('')
const company = ref('')
const country = ref('')
const marketingOptIn = ref(false)
// Consumed once here rather than read reactively, so navigating away and
// back within the same session doesn't keep re-showing a stale error.
const error = ref(oauthError.value)
oauthError.value = ''
const submitting = ref(false)
const magicLinkSent = ref(false)
const oauthPending = ref<OAuthProvider | null>(null)

// true (unlike LoginView's false) since this page's whole point is
// creating an account - full_name/company/country go along as the new
// account's lead-capture info (see handle_new_user() in schema.sql).
async function onSubmit() {
  error.value = ''
  submitting.value = true
  try {
    await signInWithMagicLink(email.value, redirectPath, true, {
      fullName: fullName.value,
      company: company.value,
      country: country.value,
      marketingOptIn: marketingOptIn.value,
    })
    magicLinkSent.value = true
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not send the link.'
  } finally {
    submitting.value = false
  }
}

function resend() {
  return resendResult(() =>
    signInWithMagicLink(email.value, redirectPath, true, {
      fullName: fullName.value,
      company: company.value,
      country: country.value,
      marketingOptIn: marketingOptIn.value,
    }),
  )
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
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="signup-title">
      <div class="content-container">
        <p class="eyebrow">Account</p>
        <h1 id="signup-title">Create an Account</h1>

        <p v-if="forPurchase && !magicLinkSent" class="signup-purchase-note">
          One step before payment: create a free account, so your copy can be licensed in your name.
          You'll go on to checkout as soon as you're signed in.
        </p>

        <div v-if="magicLinkSent" class="link-sent" role="status">
          <p class="link-sent-title">Check Your Email</p>
          <p>
            We sent a link to <strong>{{ email }}</strong
            >. Open it to finish creating your account. The link works once and expires soon.
          </p>
          <p class="link-sent-hint">
            It comes from Ratha Global &lt;noreply@rathaglobal.com&gt;. If it isn't in your inbox
            after a minute, look in Junk or Spam, and mark it as not junk so future links arrive
            normally.
          </p>
          <ResendLink :send="resend" />
          <button type="button" class="link-sent-retry" @click="magicLinkSent = false">
            Use a Different Email
          </button>
        </div>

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
            <CountryInput id="signup-country" v-model="country" required />

            <label class="checkbox-label" for="signup-marketing">
              <input id="signup-marketing" v-model="marketingOptIn" type="checkbox" />
              Yes, send me news about new editions and events from Ratha Global (optional;
              unsubscribe any time).
            </label>

            <p v-if="error" class="form-error" role="alert">{{ error }}</p>

            <button type="submit" class="button auth-submit" :disabled="submitting">
              {{ submitting ? 'Sending…' : 'Email Me a Link to Create My Account' }}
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
.signup-purchase-note {
  margin: -0.5rem 0 1.5rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-moss);
  color: var(--color-moss);
  font-size: 0.92rem;
  line-height: 1.5;
}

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
  border-top: 1px solid var(--rule);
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

.auth-form input:not([type='checkbox']) {
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--rule);
  border-radius: 0;
  background: var(--color-paper);
  color: var(--color-ink);
  font: inherit;
}

.auth-form input:focus-visible {
  outline: 2px solid var(--color-terracotta);
  outline-offset: 1px;
}

.checkbox-label {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin-top: 1rem;
  color: var(--color-ink);
  font-size: 0.85rem;
  line-height: 1.4;
  cursor: pointer;
}

.checkbox-label input[type='checkbox'] {
  flex-shrink: 0;
  margin-top: 0.2rem;
  width: auto;
}

.auth-submit {
  margin-top: 1.25rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
}

.auth-submit:hover,
.auth-submit:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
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

/* The "link sent" confirmation: a quiet panel in the site's paper and
   terracotta palette (matching the sign-in email itself) instead of one bare
   line of text, so it reads as a clear next step. */
.link-sent {
  padding: 1.25rem 1.25rem 1rem;
  border: 1px solid var(--rule);
  border-left: 4px solid var(--color-terracotta);
  background: var(--band-1);
}

.link-sent p {
  margin: 0 0 0.75rem;
}

.link-sent-title {
  font-family: var(--font-serif);
  font-size: 1.3rem;
  color: var(--color-indigo);
}

.link-sent-hint {
  font-size: 0.9rem;
  color: var(--color-moss);
}

.link-sent-retry {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-terracotta);
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}

.link-sent-retry:hover,
.link-sent-retry:focus-visible {
  color: var(--color-terracotta-deep);
}
</style>
