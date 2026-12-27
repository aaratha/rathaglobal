<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { supabase } from '../lib/supabase'

// Pay-first checkout's success_url, for a buyer who paid signed out
// (create-checkout-session). They have no session to download with yet:
// stripe-webhook has emailed them a sign-in link, and opening it takes
// them to /checkout/success, which claims the payment for their account.
// This page waits for the webhook to save the payment, then shows which
// address (masked) the link went to, with a button to send it again.

const POLL_INTERVAL_MS = 2000
const POLL_TIMEOUT_MS = 60_000

const route = useRoute()
const sessionId =
  typeof route.query.session_id === 'string' && route.query.session_id.startsWith('cs_')
    ? route.query.session_id
    : null

const state = ref<'waiting' | 'pending' | 'claimed' | 'cancelled' | 'slow' | 'missing'>(
  sessionId ? 'waiting' : 'missing',
)
const emailHint = ref('')
const resending = ref(false)
const resendNote = ref('')

let timer: ReturnType<typeof setTimeout> | null = null
let startedAt = 0

async function status(action?: 'resend') {
  const { data } = await supabase.functions
    .invoke('claim-purchases', { body: { session_id: sessionId, action } })
    .catch(() => ({ data: null }))
  return data as { state?: string; email_hint?: string; sent?: boolean } | null
}

async function checkOnce() {
  const data = await status()
  if (data?.email_hint) emailHint.value = data.email_hint
  if (data?.state === 'pending' || data?.state === 'claimed' || data?.state === 'cancelled') {
    state.value = data.state
    return
  }
  if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
    state.value = 'slow'
    return
  }
  timer = setTimeout(checkOnce, POLL_INTERVAL_MS)
}

async function resend() {
  resending.value = true
  resendNote.value = ''
  const data = await status('resend')
  resending.value = false
  resendNote.value = data?.sent
    ? 'Sent again. It can take a minute to arrive.'
    : 'We sent one less than a minute ago. Give it a moment, and check your spam folder.'
}

onMounted(() => {
  if (!sessionId) return
  startedAt = Date.now()
  checkOnce()
})
onUnmounted(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="sent-title">
      <div class="content-container">
        <p class="eyebrow">Checkout</p>

        <template v-if="state === 'missing'">
          <h1 id="sent-title">We Couldn't Find This Checkout</h1>
          <p>
            This link is missing its payment details. If you've just paid, check your email for a
            link to sign in and download your copy.
          </p>
          <p>
            Questions? Email
            <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>.
          </p>
        </template>

        <template v-else>
          <h1 id="sent-title">Check Your Email</h1>

          <div v-if="state === 'waiting'" class="sent-status" role="status">
            <span class="sent-spinner" aria-hidden="true" />
            <p>Your payment went through. Confirming it with Stripe…</p>
          </div>

          <template v-else-if="state === 'pending'">
            <p class="sent-lede">
              Your payment went through. We've sent a link to
              <strong>{{ emailHint || 'the email you gave at checkout' }}</strong
              >.
            </p>
            <p>
              Open it to sign in and download your copy. If you're new to Ratha Global, it creates
              your free account. Your receipt comes separately, from Stripe.
            </p>
            <div class="sent-actions">
              <button type="button" class="button" :disabled="resending" @click="resend">
                {{ resending ? 'Sending…' : 'Send the Link Again' }}
              </button>
            </div>
            <p v-if="resendNote" class="sent-small" role="status">{{ resendNote }}</p>
            <p class="sent-small">
              No email after a few minutes? Check your spam folder, or email
              <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a> with your Stripe
              receipt.
            </p>
          </template>

          <template v-else-if="state === 'claimed'">
            <p class="sent-lede">This purchase is already in your account.</p>
            <p>
              <RouterLink :to="{ path: '/checkout/success', query: { session_id: sessionId } }"
                >Sign in to download it</RouterLink
              >, or find it any time in Your Products.
            </p>
          </template>

          <template v-else-if="state === 'cancelled'">
            <p class="sent-lede">This payment was refunded, so there's nothing to download.</p>
            <p>
              Questions? Email
              <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>.
            </p>
          </template>

          <template v-else>
            <p class="sent-lede">
              Your payment went through, and we're still confirming it. There's no need to pay
              again.
            </p>
            <p>
              A link to sign in and download your copy will arrive by email within a few minutes. If
              it hasn't arrived within an hour, email
              <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a> with your Stripe
              receipt and we'll sort it out.
            </p>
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

/* The same symmetric gutter as the thank-you page (CheckoutSuccessView). */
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

#sent-title {
  margin-bottom: 1.5rem;
}

.sent-lede {
  font-size: 1.15rem;
}

.sent-status {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.sent-status p {
  margin: 0;
}

.sent-spinner {
  width: 1.1rem;
  height: 1.1rem;
  border: 2px solid var(--rule);
  border-top-color: var(--color-terracotta);
  border-radius: 50%;
  animation: sent-spin 0.8s linear infinite;
}

@keyframes sent-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sent-spinner {
    animation: none;
  }
}

.sent-actions {
  margin: 1.25rem 0 0.75rem;
}

.sent-small {
  color: var(--color-moss);
  font-size: 0.9rem;
}
</style>
