<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'

interface InvitePreview {
  product_name: string
  product_slug: string
  status: 'invited' | 'active' | 'revoked'
}

interface LicenseSeat {
  id: string
  license_number: string | null
  status: string
}

const route = useRoute()
const { ready, user } = useAuth()

const token = route.params.token as string
const loginPath = `/login?redirect=${encodeURIComponent(route.fullPath)}`
const signupPath = `/signup?redirect=${encodeURIComponent(route.fullPath)}`

const loading = ref(true)
const invite = ref<InvitePreview | null>(null)
const notFound = ref(false)
const error = ref('')

const claiming = ref(false)
const claimed = ref<LicenseSeat | null>(null)
const claimError = ref('')

async function loadPreview() {
  loading.value = true
  const { data, error: queryError } = await supabase
    .rpc('get_invite_preview', { p_token: token })
    .maybeSingle<InvitePreview>()

  if (queryError) {
    error.value = queryError.message
  } else if (!data) {
    notFound.value = true
  } else {
    invite.value = data
  }
  loading.value = false
}

onMounted(loadPreview)

async function claim() {
  claimError.value = ''
  claiming.value = true
  try {
    const { data, error: rpcError } = await supabase
      .rpc('claim_license_seat', { p_token: token })
      .single<LicenseSeat>()
    if (rpcError) throw rpcError
    claimed.value = data
  } catch (e) {
    claimError.value = e instanceof Error ? e.message : 'Could not claim this invite.'
  } finally {
    claiming.value = false
  }
}

const loggedIn = computed(() => Boolean(user.value))
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="invite-title">
      <div class="content-container">
        <p class="eyebrow">Invite</p>
        <h1 id="invite-title">Claim Your Access</h1>

        <p v-if="loading">Loading…</p>
        <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="notFound">
          This invite link is invalid or has expired. Ask whoever invited you for a new one, or
          <a href="mailto:contact@rathaglobal.com">contact us</a>.
        </p>

        <template v-else-if="invite">
          <template v-if="claimed">
            <p>
              You're all set - <strong>{{ invite.product_name }}</strong> is now in your account.
            </p>
            <p v-if="claimed.license_number" class="license-number">
              License number: <strong>{{ claimed.license_number }}</strong>
            </p>
            <RouterLink to="/account/owned" class="button product-cta"
              >Go to Your Products</RouterLink
            >
          </template>

          <template v-else>
            <p>
              You've been invited to access <strong>{{ invite.product_name }}</strong
              >.
            </p>

            <template v-if="!ready">
              <p>Loading…</p>
            </template>
            <template v-else-if="!loggedIn">
              <p>Log in or create an account to claim it.</p>
              <p class="invite-actions">
                <RouterLink :to="loginPath" class="button product-cta">Log In</RouterLink>
                <RouterLink :to="signupPath" class="button product-secondary-cta"
                  >Create an Account</RouterLink
                >
              </p>
            </template>
            <template v-else>
              <button type="button" class="button product-cta" :disabled="claiming" @click="claim">
                {{ claiming ? 'Claiming…' : 'Claim This Invite' }}
              </button>
              <p v-if="claimError" class="form-error" role="alert">{{ claimError }}</p>
            </template>
          </template>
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

@media (min-width: 641px) {
  section {
    padding-left: 3%;
    padding-right: 3%;
  }
}

.content-container {
  max-width: 36rem;
  margin: 0 auto;
}

.invite-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 1.5rem;
}

.license-number {
  color: var(--color-moss);
}

.product-cta {
  margin-top: 1.5rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
}

.product-cta:hover,
.product-cta:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
}

.product-cta:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.product-secondary-cta {
  margin-top: 1.5rem;
}

.form-error {
  margin-top: 1rem;
  color: var(--color-terracotta);
}
</style>
