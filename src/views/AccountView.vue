<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const { user, signOut } = useAuth()

async function onSignOut() {
  await signOut()
  router.push('/')
}

// Account deletion: a quiet link at the bottom opens a confirm panel that
// only enables the delete button once DELETE is typed. The work happens in
// the delete-account Edge Function (a browser can't delete its own auth
// user); see that function and the end of supabase/schema.sql for what is
// deleted vs kept.
const confirmingDelete = ref(false)
const deleteConfirmText = ref('')
const deleting = ref(false)
const deleteError = ref('')
const deleteInput = ref<HTMLInputElement | null>(null)
const canDelete = computed(() => deleteConfirmText.value.trim() === 'DELETE' && !deleting.value)

async function openDeleteConfirm() {
  confirmingDelete.value = true
  deleteError.value = ''
  await nextTick()
  deleteInput.value?.focus()
}

function cancelDelete() {
  confirmingDelete.value = false
  deleteConfirmText.value = ''
  deleteError.value = ''
}

async function onDeleteAccount() {
  if (!canDelete.value) return
  deleting.value = true
  deleteError.value = ''

  const { data, error: invokeError } = await supabase.functions.invoke('delete-account', {
    body: { confirm: 'DELETE' },
  })
  if (invokeError || !data?.deleted) {
    // On a non-2xx response supabase-js leaves `data` empty and puts the
    // function's JSON body on the error's response instead.
    let body: { error?: string } | null = null
    if (invokeError instanceof FunctionsHttpError) {
      body = await invokeError.context.json().catch(() => null)
    }
    deleting.value = false
    deleteError.value =
      body?.error ||
      "We couldn't delete your account. Please try again, or email contact@rathaglobal.com."
    return
  }

  // The user no longer exists on the server, so a normal (global) sign-out
  // would be rejected - just clear this browser's session.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  router.push('/')
}
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="account-title">
      <div class="content-container">
        <p class="eyebrow">Account</p>
        <h1 id="account-title">Your account</h1>
        <p v-if="user">Logged in as {{ user.email }}</p>

        <nav class="account-links" aria-label="Account sections">
          <RouterLink to="/account/purchases" class="account-link">
            <span class="account-link-title">Purchase History</span>
            <span class="account-link-desc">Everything you've bought from Ratha Global.</span>
          </RouterLink>
          <RouterLink to="/account/owned" class="account-link">
            <span class="account-link-title">Your Products</span>
            <span class="account-link-desc">Access the reports and data you own.</span>
          </RouterLink>
          <RouterLink to="/publications" class="account-link">
            <span class="account-link-title">Browse publications</span>
            <span class="account-link-desc">See what's available to purchase.</span>
          </RouterLink>
        </nav>

        <button type="button" class="button" @click="onSignOut">Log out</button>

        <div class="account-delete">
          <button
            v-if="!confirmingDelete"
            type="button"
            class="account-delete-link"
            @click="openDeleteConfirm"
          >
            Delete your account
          </button>

          <form v-else class="account-delete-panel" @submit.prevent="onDeleteAccount">
            <h2 class="account-delete-title">Delete your account</h2>
            <p>
              This permanently deletes your account and profile, and you will lose access to every
              report and dataset in it, including anything you bought. It can't be undone. We keep
              a record of past payments for accounting, as our Privacy Notice explains.
            </p>
            <label for="delete-confirm" class="account-delete-label">
              Type DELETE to confirm
            </label>
            <input
              id="delete-confirm"
              ref="deleteInput"
              v-model="deleteConfirmText"
              type="text"
              class="account-delete-input"
              autocomplete="off"
              autocapitalize="characters"
              spellcheck="false"
              :disabled="deleting"
            />
            <p v-if="deleteError" class="form-error" role="alert">{{ deleteError }}</p>
            <div class="account-delete-actions">
              <button type="submit" class="button account-delete-confirm" :disabled="!canDelete">
                {{ deleting ? 'Deleting…' : 'Delete my account' }}
              </button>
              <button
                type="button"
                class="account-delete-link"
                :disabled="deleting"
                @click="cancelDelete"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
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
  max-width: 40rem;
  margin: 0 auto;
}

#account-title {
  margin-bottom: 0.75rem;
}

.account-links {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 2rem 0;
}

.account-link {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 1rem 1.25rem;
  border: 1px solid rgba(168, 137, 88, 0.35);
  color: inherit;
  text-decoration: none;
  transition: border-color 0.2s ease;
}

.account-link:hover,
.account-link:focus-visible {
  border-color: var(--color-terracotta);
  color: inherit;
}

.account-link-title {
  font-family: var(--font-serif);
  font-size: 1.15rem;
  color: var(--color-indigo);
}

.account-link-desc {
  font-size: 0.9rem;
  color: var(--color-moss);
}

/* Deliberately quiet: small plain text below everything else, set apart
   by a thin rule, so it never competes with the page's real actions. */
.account-delete {
  margin-top: 3rem;
  padding-top: 1.25rem;
  border-top: 1px solid rgba(168, 137, 88, 0.2);
}

.account-delete-link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-moss);
  font: inherit;
  font-size: 0.85rem;
  text-decoration: underline;
  text-underline-offset: 0.15em;
  cursor: pointer;
}

.account-delete-link:hover,
.account-delete-link:focus-visible {
  color: var(--color-terracotta);
}

.account-delete-link:disabled {
  cursor: default;
  opacity: 0.6;
}

.account-delete-panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  font-size: 0.9rem;
}

.account-delete-panel p {
  margin: 0;
  font-size: inherit;
}

.account-delete-title {
  margin: 0;
  padding: 0;
  font-size: 1.05rem;
}

.account-delete-title::after {
  display: none;
}

.account-delete-label {
  font-weight: 700;
}

.account-delete-input {
  max-width: 14rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid rgba(168, 137, 88, 0.5);
  border-radius: 0;
  background: var(--color-paper);
  color: var(--color-ink);
  font: inherit;
}

.account-delete-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
}

.account-delete-confirm {
  border-color: var(--color-terracotta);
  color: var(--color-terracotta);
  font-size: 0.9rem;
}

.account-delete-confirm:hover,
.account-delete-confirm:focus-visible {
  color: var(--color-terracotta);
}

.account-delete-confirm:disabled {
  cursor: default;
  opacity: 0.5;
  transform: none;
  box-shadow: none;
}

.form-error {
  color: var(--color-terracotta);
}
</style>
