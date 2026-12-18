<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'
import { safeRedirect } from '../lib/safeRedirect'

const route = useRoute()
const router = useRouter()
const { profile, ensureProfileLoaded, updateProfile } = useAuth()

const redirectPath = safeRedirect(route.query.redirect, '/account')

const fullName = ref('')
const company = ref('')
const country = ref('')
const loading = ref(true)
const submitting = ref(false)
const error = ref('')

onMounted(async () => {
  await ensureProfileLoaded()
  fullName.value = profile.value?.full_name ?? ''
  company.value = profile.value?.company ?? ''
  country.value = profile.value?.country ?? ''
  loading.value = false
})

// Only the fields the signed-in account doesn't already have (from the
// signup form or an OAuth provider's own metadata) get asked for here -
// see handle_new_user() in schema.sql for what each auth method already
// supplies.
const needsFullName = computed(() => !profile.value?.full_name)
const needsCompany = computed(() => !profile.value?.company)
const needsCountry = computed(() => !profile.value?.country)

async function onSubmit() {
  error.value = ''
  submitting.value = true
  try {
    const fields: Record<string, string> = {}
    if (needsFullName.value) fields.full_name = fullName.value
    if (needsCompany.value) fields.company = company.value
    if (needsCountry.value) fields.country = country.value
    await updateProfile(fields)
    router.push(redirectPath)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not save your details.'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="complete-profile-title">
      <div class="content-container">
        <p class="eyebrow">Account</p>
        <h1 id="complete-profile-title">Complete your profile</h1>
        <p>A few more details before you can access reports and data.</p>

        <p v-if="loading">Loading…</p>
        <form v-else class="auth-form" @submit.prevent="onSubmit">
          <template v-if="needsFullName">
            <label for="profile-name">Full name</label>
            <input id="profile-name" v-model="fullName" type="text" required autocomplete="name" />
          </template>

          <template v-if="needsCompany">
            <label for="profile-company">Company</label>
            <input
              id="profile-company"
              v-model="company"
              type="text"
              required
              autocomplete="organization"
            />
          </template>

          <template v-if="needsCountry">
            <label for="profile-country">Country</label>
            <input
              id="profile-country"
              v-model="country"
              type="text"
              required
              autocomplete="country-name"
            />
          </template>

          <p v-if="error" class="form-error" role="alert">{{ error }}</p>

          <button type="submit" class="button auth-submit" :disabled="submitting">
            {{ submitting ? 'Saving…' : 'Continue' }}
          </button>
        </form>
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
  max-width: 28rem;
  margin: 0 auto;
}

#complete-profile-title {
  margin-bottom: 0.5rem;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin-top: 1.5rem;
}

.auth-form label {
  margin-top: 0.75rem;
  font-size: 0.9rem;
  color: var(--color-moss);
}

.auth-form input {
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
</style>
