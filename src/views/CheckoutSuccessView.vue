<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { downloadProductFile } from '../lib/downloadProduct'

// Where Stripe sends a buyer after a successful payment
// (create-checkout-session's success_url). The purchases rows themselves
// are only ever written by stripe-webhook once Stripe confirms the payment,
// which can land a few seconds after this page loads - so this page polls
// for the rows carrying this checkout session's id instead of assuming
// they're already there.
//
// Pay-first checkout also lands here, from the sign-in link emailed after
// a signed-out payment: each check first asks claim-purchases to attach
// that payment to the account (useAuth asks on sign-in too; whichever
// arrives first does it). An item the account already owned is refunded
// rather than granted, and this page says so.

interface PurchasedProduct {
  id: string
  slug: string
  name: string
  storage_path: string | null
  // From the purchases row, not the product: each paid row gets its own
  // (schema.sql's assign_purchase_license_number), so a bundle's items
  // each carry a different one.
  license_number: string | null
}

const POLL_INTERVAL_MS = 2000
const POLL_TIMEOUT_MS = 60_000

const route = useRoute()
const { user, profile } = useAuth()

const sessionId =
  typeof route.query.session_id === 'string' && route.query.session_id.startsWith('cs_')
    ? route.query.session_id
    : null

const state = ref<'waiting' | 'ready' | 'slow' | 'missing' | 'refunded'>(
  sessionId ? 'waiting' : 'missing',
)
// Pay-first: what claim-purchases did with this payment, once it has.
interface ClaimOutcome {
  state: 'none' | 'unclaimed' | 'claimed'
  granted?: boolean
  refunded?: { names: string[]; amount: string | null } | null
}
const claim = ref<ClaimOutcome | null>(null)
const refundNote = computed(() => {
  const refunded = claim.value?.refunded
  if (!refunded?.names.length) return ''
  const names = refunded.names.join(' and ')
  return `You already had ${names}, so we've refunded ${refunded.amount ?? 'that part of your payment'} to your card.`
})
const items = ref<PurchasedProduct[]>([])
const downloading = ref<string | null>(null)
const downloadError = ref('')
// Shared by every row from this one payment (the bundle and everything it
// unlocks all carry the same payment intent) - so one value covers the
// whole purchase, not one per item.
const paymentIntentId = ref<string | null>(null)
const receiptPending = ref(false)
const receiptError = ref('')

let timer: ReturnType<typeof setTimeout> | null = null
let startedAt = 0

// A bundle grants several rows from one payment - the bundle row itself
// has no file of its own, so list it last.
const sortedItems = computed(() =>
  [...items.value].sort((a, b) => Number(!a.storage_path) - Number(!b.storage_path)),
)
const itemNames = computed(() => sortedItems.value.filter((p) => p.storage_path).map((p) => p.name))
const licenseeName = computed(() => profile.value?.full_name?.trim() || '')

async function claimOnce(checkoutSessionId: string) {
  const { data } = await supabase.functions
    .invoke('claim-purchases', { body: { session_id: checkoutSessionId } })
    .catch(() => ({ data: null }))
  // No answer (pay-first not deployed, or a network blip): treated as an
  // ordinary signed-in checkout, so the page isn't held up asking again.
  claim.value = (data?.outcome as ClaimOutcome | undefined) ?? { state: 'none' }
}

async function checkOnce() {
  if (!sessionId || !user.value) return
  if (claim.value?.state !== 'claimed' && claim.value?.state !== 'none') {
    await claimOnce(sessionId)
  }
  if (claim.value?.state === 'claimed' && claim.value.granted === false) {
    state.value = 'refunded'
    return
  }
  const userId = user.value.id
  const checkoutSessionId = sessionId
  const query = (columns: string) =>
    supabase
      .from('purchases')
      .select(columns)
      .eq('user_id', userId)
      .eq('stripe_checkout_session_id', checkoutSessionId)
  let { data, error } = await query(
    'stripe_payment_intent_id, license_number, products ( id, slug, name, storage_path )',
  )
  // 42703 = undefined column: the database hasn't had
  // purchase-license-numbers.sql run yet. Confirm the purchase without the
  // license number rather than polling until it times out.
  if (error?.code === '42703') {
    ;({ data } = await query('stripe_payment_intent_id, products ( id, slug, name, storage_path )'))
  }

  const rows = (data ?? []) as unknown as {
    stripe_payment_intent_id: string | null
    license_number: string | null
    products: Omit<PurchasedProduct, 'license_number'> | null
  }[]
  const found = rows.flatMap((row) =>
    row.products ? [{ ...row.products, license_number: row.license_number ?? null }] : [],
  )

  if (found.length > 0) {
    items.value = found
    paymentIntentId.value = rows[0]?.stripe_payment_intent_id ?? null
    state.value = 'ready'
    return
  }
  if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
    state.value = 'slow'
    return
  }
  timer = setTimeout(checkOnce, POLL_INTERVAL_MS)
}

function startPolling() {
  if (!sessionId) return
  if (timer) clearTimeout(timer)
  state.value = 'waiting'
  startedAt = Date.now()
  checkOnce()
}

async function download(product: PurchasedProduct) {
  if (!product.storage_path) return
  downloadError.value = ''
  downloading.value = product.id
  try {
    await downloadProductFile(product.slug, product.storage_path)
  } catch {
    downloadError.value =
      "We couldn't prepare your download just now. Try again in a moment, or from Your Products."
  } finally {
    downloading.value = null
  }
}

// Same Stripe-hosted page the emailed receipt links to - available right
// away, rather than making the buyer wait for or dig through that email.
async function viewReceipt() {
  if (!paymentIntentId.value) return
  receiptError.value = ''
  receiptPending.value = true
  try {
    const { data, error: fnError } = await supabase.functions.invoke('receipt-url', {
      body: { payment_intent_id: paymentIntentId.value },
    })
    if (fnError || !data?.url) throw fnError ?? new Error('No receipt URL returned')
    window.open(data.url, '_blank', 'noopener')
  } catch {
    receiptError.value = "Couldn't open the receipt - try again, or wait for Stripe's email."
  } finally {
    receiptPending.value = false
  }
}

onMounted(startPolling)
onUnmounted(() => {
  if (timer) clearTimeout(timer)
})
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="checkout-title">
      <div class="content-container">
        <p class="eyebrow">Checkout</p>

        <template v-if="state === 'missing'">
          <h1 id="checkout-title">We Couldn't Find This Checkout</h1>
          <p>
            This link is missing its payment details. If you've just paid, your purchase will be
            listed in <RouterLink to="/account/owned">Your Products</RouterLink> once Stripe
            confirms it, usually within a minute.
          </p>
          <p>
            Questions? Email
            <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>.
          </p>
        </template>

        <template v-else>
          <h1 id="checkout-title">Thank You for Your Purchase</h1>

          <template v-if="state === 'refunded'">
            <p class="checkout-lede">
              {{ refundNote || "You already had this, so we've refunded your payment." }}
            </p>
            <p>
              Your copy is in <RouterLink to="/account/owned">Your Products</RouterLink>, ready to
              download. The refund reaches your card within 5 to 10 business days.
            </p>
          </template>

          <div v-else-if="state === 'waiting'" class="checkout-status" role="status">
            <span class="checkout-spinner" aria-hidden="true" />
            <p>Confirming your payment with Stripe. This usually takes a few seconds.</p>
          </div>

          <template v-else-if="state === 'slow'">
            <p class="checkout-lede">
              Your payment is still being confirmed. This is taking longer than usual, but there's
              no need to buy again: you won't be charged twice.
            </p>
            <p>
              Your purchase will appear in
              <RouterLink to="/account/owned">Your Products</RouterLink> as soon as Stripe confirms
              it, usually within a few minutes. If it hasn't appeared within an hour, email
              <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a> with your Stripe
              receipt and we'll sort it out.
            </p>
            <p v-if="user?.email" class="checkout-small">
              Make sure you're signed in as <strong>{{ user.email }}</strong
              >, the account you bought with.
            </p>
            <div class="checkout-actions">
              <button type="button" class="button checkout-primary" @click="startPolling">
                Check Again
              </button>
              <RouterLink to="/account/owned" class="button">Your Products</RouterLink>
            </div>
          </template>

          <template v-else>
            <p class="checkout-lede">
              Your payment went through<template v-if="itemNames.length">
                and {{ itemNames.join(' and ') }} {{ itemNames.length === 1 ? 'is' : 'are' }} now in
                your account</template
              >.
            </p>

            <p v-if="refundNote" class="checkout-refund">{{ refundNote }}</p>

            <div class="checkout-items">
              <div
                v-for="product in sortedItems.filter((p) => p.storage_path)"
                :key="product.id"
                class="checkout-item"
              >
                <div>
                  <h2 class="checkout-item-name">{{ product.name }}</h2>
                  <p v-if="product.license_number" class="checkout-item-license">
                    License number: {{ product.license_number }}
                  </p>
                </div>
                <button
                  type="button"
                  class="button checkout-primary"
                  :disabled="downloading === product.id"
                  @click="download(product)"
                >
                  {{ downloading === product.id ? 'Preparing your copy…' : 'Download Your Copy' }}
                </button>
              </div>
            </div>
            <p v-if="downloadError" class="form-error" role="alert">{{ downloadError }}</p>

            <h2 class="checkout-next-title">What Happens Next</h2>
            <ul class="checkout-next">
              <li>
                Your copy is personalized<template v-if="licenseeName">
                  to <strong>{{ licenseeName }}</strong></template
                >
                under a single-user license. Please don't share or repost it.
              </li>
              <li v-if="user?.email">
                Stripe will email your receipt to <strong>{{ user.email }}</strong
                >.
                <button
                  v-if="paymentIntentId"
                  type="button"
                  class="checkout-receipt-link"
                  :disabled="receiptPending"
                  @click="viewReceipt"
                >
                  {{ receiptPending ? 'Opening…' : 'View It Now' }}
                </button>
                <span v-if="receiptError" class="form-error checkout-receipt-error" role="alert">{{
                  receiptError
                }}</span>
              </li>
              <li>
                You can download it again any time from
                <RouterLink to="/account/owned">Your Products</RouterLink>, and see this order in
                your <RouterLink to="/account/purchases">Purchase History</RouterLink>.
              </li>
              <li>
                Questions about your purchase or license? Email
                <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>.
              </li>
            </ul>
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

#checkout-title {
  margin-bottom: 1.5rem;
}

.checkout-lede {
  font-size: 1.15rem;
}

.checkout-refund {
  padding: 0.75rem 1rem;
  border-left: 2px solid var(--color-terracotta);
  background: color-mix(in srgb, var(--color-terracotta) 6%, var(--color-paper));
}

.checkout-small {
  font-size: 0.95rem;
  color: var(--color-moss);
}

.checkout-status {
  display: flex;
  align-items: center;
  gap: 0.85rem;
}

.checkout-status p {
  margin: 0;
}

.checkout-spinner {
  flex-shrink: 0;
  width: 1.25rem;
  height: 1.25rem;
  border: 2px solid var(--rule);
  border-top-color: var(--color-terracotta);
  border-radius: 50%;
  animation: checkout-spin 0.9s linear infinite;
}

@keyframes checkout-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .checkout-spinner {
    animation-duration: 3s;
  }
}

.checkout-items {
  display: grid;
  gap: 1rem;
  margin: 1.5rem 0;
}

.checkout-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.25rem 1.5rem;
  border: 1px solid var(--rule);
  background: var(--color-paper);
}

.checkout-item-name {
  margin: 0;
  font-size: 1.25rem;
}

.checkout-item-name::after {
  display: none;
}

.checkout-item-license {
  margin: 0.3rem 0 0;
  color: var(--color-moss);
  font-size: 0.9rem;
}

.checkout-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 1.5rem;
}

.checkout-primary {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
}

.checkout-primary:hover,
.checkout-primary:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
}

.checkout-primary:disabled {
  opacity: 0.6;
  cursor: default;
}

.checkout-next-title {
  margin: 2rem 0 0.75rem;
  font-size: 1.25rem;
}

.checkout-next {
  margin: 0;
  padding-left: 1.2rem;
}

.checkout-next li + li {
  margin-top: 0.5rem;
}

.form-error {
  color: var(--color-terracotta);
}

/* Inline within the bullet's own sentence, not a separate button - "view
   it now" reads as part of the sentence alongside Stripe's own email
   promise, not a competing call to action. */
.checkout-receipt-link {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-terracotta);
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

.checkout-receipt-link:hover,
.checkout-receipt-link:focus-visible {
  color: var(--color-terracotta-deep);
}

.checkout-receipt-link:disabled {
  cursor: default;
  opacity: 0.6;
}

.checkout-receipt-error {
  display: block;
  margin-top: 0.3rem;
  font-size: 0.9rem;
}
</style>
