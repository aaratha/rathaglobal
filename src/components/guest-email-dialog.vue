<script setup lang="ts">
// Pay-first checkout, signed out: before Stripe, the buyer types the email
// for their sign-in link twice, so a typo can't send a paid copy to an
// address nobody reads. Stripe's page then shows that email, already
// filled in. A native <dialog>: focus stays inside, Esc closes it.
import { nextTick, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

const props = defineProps<{
  open: boolean
  // Where Log in returns to (the Buy Now, resumed).
  loginTo: string
}>()
const emit = defineEmits<{ submit: [email: string]; close: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const email = ref('')
const confirmEmail = ref('')
const error = ref('')
const emailInput = ref<HTMLInputElement | null>(null)

watch(
  () => props.open,
  async (open) => {
    await nextTick()
    if (!dialog.value) return
    if (open && !dialog.value.open) {
      error.value = ''
      dialog.value.showModal()
      emailInput.value?.focus()
    } else if (!open && dialog.value.open) {
      dialog.value.close()
    }
  },
  { immediate: true },
)

const normalize = (value: string) => value.trim().toLowerCase()

function onSubmit() {
  if (normalize(email.value) !== normalize(confirmEmail.value)) {
    error.value = "The two emails don't match. Check them and try again."
    return
  }
  error.value = ''
  emit('submit', email.value.trim())
}
</script>

<template>
  <dialog
    ref="dialog"
    class="guest-email"
    aria-labelledby="guest-email-title"
    @close="emit('close')"
    @click.self="emit('close')"
  >
    <form class="guest-email-body" @submit.prevent="onSubmit">
      <p id="guest-email-title" class="guest-email-title">Where Should We Send Your Copy?</p>
      <p class="guest-email-text">
        After payment we'll email a link to this address. Opening it signs you in and gives you the
        download. If you're new, it sets up your free account.
      </p>

      <label for="guest-email">Email</label>
      <input
        id="guest-email"
        ref="emailInput"
        v-model="email"
        type="email"
        required
        autocomplete="email"
      />

      <label for="guest-email-confirm">Confirm email</label>
      <input
        id="guest-email-confirm"
        v-model="confirmEmail"
        type="email"
        required
        autocomplete="email"
      />

      <p v-if="error" class="form-error" role="alert">{{ error }}</p>

      <div class="guest-email-actions">
        <button type="submit" class="button guest-email-submit">Continue to Payment</button>
        <button type="button" class="guest-email-cancel" @click="emit('close')">Cancel</button>
      </div>
      <p class="guest-email-login">
        Have an account? <RouterLink :to="loginTo">Log in</RouterLink> first.
      </p>
    </form>
  </dialog>
</template>

<style scoped>
.guest-email {
  width: min(28rem, calc(100vw - 2rem));
  padding: 0;
  border: 1px solid var(--rule);
  border-top: 3px solid var(--color-terracotta);
  border-radius: 0;
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.3);
}

.guest-email::backdrop {
  background: rgba(20, 28, 36, 0.45);
}

.guest-email-body {
  display: flex;
  flex-direction: column;
  padding: 1.5rem 1.5rem 1.25rem;
}

.guest-email-title {
  margin: 0 0 0.5rem;
  font-family: var(--font-serif);
  font-size: 1.35rem;
  color: var(--color-indigo);
}

.guest-email-text {
  margin: 0 0 1.1rem;
  font-size: 0.95rem;
  line-height: 1.5;
}

.guest-email label {
  margin: 0 0 0.3rem;
  font-size: 0.85rem;
  color: var(--color-moss);
}

.guest-email input {
  margin: 0 0 0.9rem;
  padding: 0.6rem 0.7rem;
  border: 1px solid var(--rule);
  border-radius: 0;
  background: var(--band-1);
  color: var(--color-ink);
  font: inherit;
}

.guest-email input:focus-visible {
  outline: 2px solid var(--color-terracotta);
  outline-offset: 1px;
}

.guest-email .form-error {
  margin: -0.3rem 0 0.9rem;
}

.guest-email-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  margin: 0.25rem 0 0.9rem;
}

.guest-email-submit {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  cursor: pointer;
}

.guest-email-submit:hover,
.guest-email-submit:focus-visible {
  border-color: var(--color-terracotta-deep);
  background: var(--color-terracotta-deep);
  color: var(--color-on-accent);
}

.guest-email-cancel {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-text-soft);
  font: inherit;
  font-size: 0.92rem;
  text-decoration: underline;
  cursor: pointer;
}

.guest-email-login {
  margin: 0;
  font-size: 0.9rem;
  color: var(--color-moss);
}
</style>
