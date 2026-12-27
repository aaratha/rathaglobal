<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { useCart } from '../composables/useCart'
import { downloadProductFile } from '../lib/downloadProduct'

// Where Stripe sends a buyer after a successful payment
// (create-checkout-session's success_url). The purchases rows themselves
// are only ever written by stripe-webhook once Stripe confirms the payment,
// which can land a few seconds after this page loads - so this page polls
// for the rows carrying this checkout session's id instead of assuming
// they're already there.
//
// Two kinds of buyer land here:
//   signed in - the page reads their own purchases rows (checkSignedIn).
//   a guest   - paid without signing in (pay-first checkout). They have no
//               session to read anything with, so the page asks the
//               checkout-status Edge Function, which answers for the
//               Checkout Session id in the URL (checkGuest). stripe-webhook
//               makes their account from the email they gave Stripe; if it
//               is a new one, the download is handed over right here, on
//               the strength of that same id (download-product). If the
//               email already had an account, they sign in to it instead.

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

// What checkout-status says about a guest's purchase.
interface GuestPurchase {
  // 'new': the account was made by this payment. 'existing': the email
  // already had one, and the purchase was added to it.
  account: 'new' | 'existing'
  email: string | null
  licensee: string | null
  // Whether this page may hand over the file (a new account, within a day
  // of paying). Otherwise the buyer signs in.
  canDownload: boolean
}

const POLL_INTERVAL_MS = 2000
const POLL_TIMEOUT_MS = 60_000
// checkout-status not answering this many times in a row: stop asking and
// offer the log-in route instead (it also covers an older deployment that
// doesn't have the function).
const MAX_STATUS_FAILURES = 3
const CONTACT_EMAIL = 'contact@rathaglobal.com'

const route = useRoute()
const { user, profile, ready, ensureProfileLoaded, signInWithMagicLink } = useAuth()
const cart = useCart()

const sessionId =
  typeof route.query.session_id === 'string' && route.query.session_id.startsWith('cs_')
    ? route.query.session_id
    : null

// sign_in: paid from an account, but nobody is signed in here now.
// already_owned: a guest paid for what their email's account already has.
const state = ref<'waiting' | 'ready' | 'slow' | 'missing' | 'sign_in' | 'already_owned'>(
  sessionId ? 'waiting' : 'missing',
)
const items = ref<PurchasedProduct[]>([])
const guest = ref<GuestPurchase | null>(null)
// Known for a guest as soon as Stripe has the payment, before the rows.
const guestEmail = ref<string | null>(null)
const ownedNames = ref<string[]>([])
const downloading = ref<string | null>(null)
const downloadError = ref('')
// Shared by every row from this one payment (the bundle and everything it
// unlocks all carry the same payment intent) - so one value covers the
// whole purchase, not one per item.
const paymentIntentId = ref<string | null>(null)
const receiptPending = ref(false)
const receiptError = ref('')
const linkState = ref<'idle' | 'sending' | 'sent' | 'error'>('idle')

let timer: ReturnType<typeof setTimeout> | null = null
let startedAt = 0
let statusFailures = 0
// Signed in, and checkout-status has said this isn't a guest payment: stop
// asking it, and wait for the account's own rows.
let ownRowsOnly = false

// A bundle grants several rows from one payment - the bundle row itself
// has no file of its own, so list it last.
const sortedItems = computed(() =>
  [...items.value].sort((a, b) => Number(!a.storage_path) - Number(!b.storage_path)),
)
const itemNames = computed(() => sortedItems.value.filter((p) => p.storage_path).map((p) => p.name))
const licenseeName = computed(
  () => (guest.value ? guest.value.licensee : profile.value?.full_name)?.trim() || '',
)
const buyerEmail = computed(() => (guest.value ? guest.value.email : user.value?.email) || '')
// A guest whose download isn't handed over here signs in for it.
const mustSignIn = computed(() => Boolean(guest.value && !guest.value.canDownload))
const loginBack = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))
const loginToProducts = { path: '/login', query: { redirect: '/account/owned' } }

function finish(found: PurchasedProduct[]) {
  items.value = found
  // Bought now, so out of the cart (if they came from it).
  cart.remove(found.map((p) => p.slug))
  state.value = 'ready'
}

function pollAgain() {
  if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
    state.value = 'slow'
    return
  }
  timer = setTimeout(checkOnce, POLL_INTERVAL_MS)
}

async function checkSignedIn(userId: string, checkoutSessionId: string) {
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
    paymentIntentId.value = rows[0]?.stripe_payment_intent_id ?? null
    finish(found)
    return true
  }
  return false
}

// signedIn: someone is signed in, but this payment's rows aren't on their
// account. That's a guest payment seen from an account: they paid signed
// out and signed in since (to the account that already had the item, after
// being told so here, or to a different one). Its outcome is shown the
// same way, except that the download is never handed over on the session
// id: download-product would treat the request as the signed-in user's.
// Anything else it says is ignored, and the page keeps waiting for the
// account's own rows as it always has.
async function checkGuest(checkoutSessionId: string, signedIn: boolean) {
  const { data, error } = await supabase.functions.invoke('checkout-status', {
    body: { session_id: checkoutSessionId },
  })
  if (error || !data?.state) {
    statusFailures += 1
    if (!signedIn && statusFailures >= MAX_STATUS_FAILURES) {
      state.value = 'sign_in'
      return
    }
    pollAgain()
    return
  }
  statusFailures = 0
  if (typeof data.email === 'string') guestEmail.value = data.email

  if (data.state === 'ready' && Array.isArray(data.items)) {
    guest.value = {
      account: data.account === 'new' ? 'new' : 'existing',
      email: guestEmail.value,
      licensee: typeof data.licensee === 'string' ? data.licensee : null,
      canDownload: data.can_download === true && !signedIn,
    }
    finish(data.items as PurchasedProduct[])
    return
  }
  if (data.state === 'already_owned') {
    ownedNames.value = Array.isArray(data.names) ? data.names : []
    state.value = 'already_owned'
    return
  }
  if (data.state === 'sign_in' || data.state === 'missing') {
    if (!signedIn) {
      state.value = data.state
      return
    }
    // Not a guest payment: an ordinary signed-in one, still on its way.
    ownRowsOnly = true
  }
  pollAgain()
}

async function checkOnce() {
  if (!sessionId) return
  if (user.value) {
    if (await checkSignedIn(user.value.id, sessionId)) return
    if (ownRowsOnly) {
      pollAgain()
      return
    }
  }
  await checkGuest(sessionId, Boolean(user.value))
}

function startPolling() {
  if (!sessionId) return
  if (timer) clearTimeout(timer)
  state.value = 'waiting'
  startedAt = Date.now()
  statusFailures = 0
  checkOnce()
}

async function download(product: PurchasedProduct) {
  if (!product.storage_path) return
  downloadError.value = ''
  downloading.value = product.id
  try {
    await downloadProductFile(
      product.slug,
      product.storage_path,
      undefined,
      guest.value ? sessionId : null,
    )
  } catch {
    // For a guest this also covers a page left open past the day the
    // session id is good for: logging in always works.
    downloadError.value = guest.value
      ? `We couldn't prepare your download from this page. Try again in a moment, or log in with ${buyerEmail.value || 'the email you paid with'} to download it from Your Products. Questions: ${CONTACT_EMAIL}.`
      : "We couldn't prepare your download just now. Try again in a moment, or from Your Products."
  } finally {
    downloading.value = null
  }
}

// For a guest who has to sign in for the download: the ordinary sign-in
// link, to the address they paid with, landing on Your Products. Never
// creates an account - by now the address has one.
async function sendSignInLink() {
  if (!buyerEmail.value) return
  linkState.value = 'sending'
  try {
    await signInWithMagicLink(buyerEmail.value, '/account/owned', false)
    linkState.value = 'sent'
  } catch {
    linkState.value = 'error'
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

// Not behind requiresAuth (see the router), so whether anyone is signed in
// isn't known until auth has loaded.
onMounted(async () => {
  await ready
  // For "personalized to <name>". The router's requiresAuth guard used to
  // load it on the way in.
  if (user.value) await ensureProfileLoaded()
  startPolling()
})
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

        <template v-else-if="state === 'sign_in'">
          <h1 id="checkout-title">Log In to See Your Purchase</h1>
          <p class="checkout-lede">
            This purchase is in your account. Log in and you'll come straight back to this page.
          </p>
          <div class="checkout-actions">
            <RouterLink :to="loginBack" class="button checkout-primary">Log In</RouterLink>
          </div>
          <p class="checkout-small">
            Questions? Email
            <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>.
          </p>
        </template>

        <template v-else-if="state === 'already_owned'">
          <h1 id="checkout-title">You Already Have This</h1>
          <p class="checkout-lede">
            The account for <strong>{{ guestEmail }}</strong> already has
            {{ ownedNames.length ? ownedNames.join(' and ') : 'this item' }}, so this payment didn't
            add anything new.
          </p>
          <p>
            Please email
            <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a> with your Stripe
            receipt and we'll sort it out.
          </p>
          <p>
            Your copy is in Your Products.
            <template v-if="user"
              ><RouterLink to="/account/owned">Open Your Products</RouterLink>.</template
            >
            <template v-else>
              <RouterLink :to="loginToProducts">Log in</RouterLink> with that email address to get
              to it. We'll email you a sign-in link; there's no password.
            </template>
          </p>
        </template>

        <template v-else>
          <h1 id="checkout-title">Thank You for Your Purchase</h1>

          <div v-if="state === 'waiting'" class="checkout-status" role="status">
            <span class="checkout-spinner" aria-hidden="true" />
            <p>Confirming your payment with Stripe. This usually takes a few seconds.</p>
          </div>

          <template v-else-if="state === 'slow'">
            <p class="checkout-lede">
              Your payment is still being confirmed. This is taking longer than usual, but there's
              no need to buy again: you won't be charged twice.
            </p>
            <p v-if="user">
              Your purchase will appear in
              <RouterLink to="/account/owned">Your Products</RouterLink> as soon as Stripe confirms
              it, usually within a few minutes. If it hasn't appeared within an hour, email
              <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a> with your Stripe
              receipt and we'll sort it out.
            </p>
            <p v-else>
              Your download will be ready as soon as Stripe confirms it, usually within a few
              minutes. Keep this page open and check again. If it isn't ready within an hour, email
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
              <RouterLink v-if="user" to="/account/owned" class="button">Your Products</RouterLink>
            </div>
          </template>

          <template v-else>
            <p v-if="mustSignIn" class="checkout-lede">
              Your payment went through<template v-if="itemNames.length">
                and {{ itemNames.join(' and ') }} {{ itemNames.length === 1 ? 'has' : 'have' }} been
                added to the account for <strong>{{ buyerEmail }}</strong></template
              >.
            </p>
            <p v-else-if="guest" class="checkout-lede">
              Your payment went through<template v-if="itemNames.length">
                and {{ itemNames.join(' and ') }} {{ itemNames.length === 1 ? 'is' : 'are' }} ready
                to download</template
              >.
            </p>
            <p v-else class="checkout-lede">
              Your payment went through<template v-if="itemNames.length">
                and {{ itemNames.join(' and ') }} {{ itemNames.length === 1 ? 'is' : 'are' }} now in
                your account</template
              >.
            </p>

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
                  v-if="!mustSignIn"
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

            <!-- A guest whose email already had an account (or who came
                 back after a day): the download is in that account. -->
            <div v-if="mustSignIn" class="checkout-signin">
              <p v-if="linkState === 'sent'" role="status">
                <strong>Check your email.</strong> We've sent a sign-in link to
                <strong>{{ buyerEmail }}</strong
                >. It opens Your Products, where your download is.
              </p>
              <template v-else>
                <p>
                  Sign in to download. We'll email a sign-in link to
                  <strong>{{ buyerEmail }}</strong
                  >; there's no password.
                </p>
                <button
                  type="button"
                  class="button checkout-primary"
                  :disabled="linkState === 'sending'"
                  @click="sendSignInLink"
                >
                  {{ linkState === 'sending' ? 'Sending…' : 'Email Me a Sign-In Link' }}
                </button>
                <p v-if="linkState === 'error'" class="form-error" role="alert">
                  We couldn't send the link. Try again, or
                  <RouterLink :to="{ path: '/login', query: { redirect: '/account/owned' } }"
                    >log in here</RouterLink
                  >.
                </p>
              </template>
            </div>

            <h2 class="checkout-next-title">What Happens Next</h2>
            <ul class="checkout-next">
              <li v-if="guest?.account !== 'existing'">
                Your copy is personalized<template v-if="licenseeName">
                  to <strong>{{ licenseeName }}</strong></template
                >
                under a single-user license. Please don't share or repost it.
              </li>
              <li v-else>
                Your copy is personalized to the name on your account, under a single-user license.
                Please don't share or repost it.
              </li>
              <li v-if="buyerEmail">
                Stripe will email your receipt to <strong>{{ buyerEmail }}</strong
                >.
                <button
                  v-if="user && paymentIntentId"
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
              <li v-if="mustSignIn">
                Once you're signed in, it's in Your Products, to download whenever you need it.
              </li>
              <li v-else-if="guest">
                To download it again later,
                <RouterLink :to="{ path: '/login', query: { redirect: '/account/owned' } }"
                  >log in</RouterLink
                >
                with <strong>{{ buyerEmail }}</strong
                >. We'll email you a sign-in link; there's no password to remember.
              </li>
              <li v-else>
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

/* A guest who signs in for the download (see mustSignIn). */
.checkout-signin {
  margin: 1.5rem 0;
  padding: 1.25rem 1.5rem;
  border: 1px solid var(--rule);
}

.checkout-signin p:first-child {
  margin-top: 0;
}

.checkout-signin p:last-child {
  margin-bottom: 0;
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
