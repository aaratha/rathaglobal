<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { useCart } from '../composables/useCart'
import { fetchLivePrice, formatCents, type LivePrice } from '../lib/livePrices'
import {
  SUBSCRIPTION_DISCOUNT_PERCENT,
  TIERS,
  editionLabel,
  isCurrentEditionOnly,
  type Tier,
} from '../lib/tiers'
import EditionTabs from '../components/edition-tabs.vue'
import { goToCheckout } from '../lib/checkoutRedirect'
import { REQUEST_TOPICS } from '../lib/requestTopics'

// The cart, in two parts:
//   Buy now        - items sold online (product-price returns a price for
//                    them), paid together in one Stripe Checkout
//                    (create-checkout-session with slugs). Needs an account,
//                    unless pay-first checkout is on (see paysFirst).
//                    Publications sells such an item straight from its row
//                    (Buy Now), so one only gets here from an older cart or
//                    a ?add= link.
//   Request a price - everything else (Enterprise, Professional items not
//                    sold online yet, and the subscription and custom
//                    work, which aren't catalogue products). A form on the
//                    page: "Send Request" posts the items, editions and
//                    the visitor's details to the request-price Edge
//                    Function, which sends them on to us. No account
//                    needed. If that fails, the same request is offered as
//                    an email from the visitor's own email app instead.

interface Product {
  id: string
  slug: string
  name: string
  tier: Tier | null
  stripe_price_id: string | null
  // Not a catalogue product: the subscription or custom work
  // (lib/requestTopics.ts). Requested like one, but with no editions.
  topic?: boolean
}

const TOPIC_PRODUCTS: Product[] = Object.entries(REQUEST_TOPICS).map(([slug, name]) => ({
  id: `topic:${slug}`,
  slug,
  name,
  tier: null,
  stripe_price_id: null,
  topic: true,
}))

const CONTACT_EMAIL = 'contact@rathaglobal.com'

const route = useRoute()
const router = useRouter()
const { user, profile, ready, ensureProfileLoaded, isProfileComplete } = useAuth()
const cart = useCart()

const products = ref<Product[]>([])
const prices = ref<Record<string, LivePrice>>({})
const ownedIds = ref<Set<string>>(new Set())
// item product id -> the bundles in the catalogue that include it.
const bundlesByItemId = ref<Map<string, string[]>>(new Map())
const loading = ref(true)
const loadError = ref('')
const checkingOut = ref(false)
const checkoutError = ref('')
const cancelled = ref(route.query.checkout === 'cancelled')

const form = ref({ name: '', email: '', organization: '', country: '', users: '', notes: '' })
// Left empty by people; a filled one marks an automated submission, which
// request-price then quietly drops.
const website = ref('')
const sending = ref(false)
// The address a request just went out for (shows the confirmation).
const sentTo = ref('')
const sendFailed = ref(false)

onMounted(async () => {
  if (route.query.checkout) {
    const rest = { ...route.query }
    delete rest.checkout
    router.replace({ query: rest })
  }

  await ready

  const { data, error } = await supabase
    .from('products')
    .select('id, slug, name, tier, stripe_price_id')
    // Unlisted products can't be added from the site; one left in a cart
    // drops out as no longer in the catalogue (below).
    .eq('listed', true)
  if (error) {
    loadError.value = error.message
    loading.value = false
    return
  }
  products.value = [...(data ?? []), ...TOPIC_PRODUCTS]

  const { data: bundleRows } = await supabase
    .from('bundle_items')
    .select('bundle_product_id, item_product_id')
  const byItem = new Map<string, string[]>()
  for (const row of bundleRows ?? []) {
    byItem.set(row.item_product_id, [...(byItem.get(row.item_product_id) ?? []), row.bundle_product_id])
  }
  bundlesByItemId.value = byItem

  if (user.value) {
    const { data: owned } = await supabase
      .from('purchases')
      .select('product_id')
      .eq('user_id', user.value.id)
    ownedIds.value = new Set((owned ?? []).map((row) => row.product_id))
    await ensureProfileLoaded()
  }

  // Anything no longer in the catalogue (or free) drops out of the cart.
  const known = new Set(products.value.filter((p) => p.tier !== 'open').map((p) => p.slug))
  const stale = cart.items.value.filter((item) => !known.has(item.slug)).map((item) => item.slug)
  if (stale.length) cart.remove(stale)

  await Promise.all(
    products.value
      .filter((p) => p.tier === 'professional' && p.stripe_price_id && cart.has(p.slug))
      .map(async (p) => {
        const price = await fetchLivePrice(p.slug)
        if (price) prices.value = { ...prices.value, [p.slug]: price }
      }),
  )

  loading.value = false
})

// Fill the request form from the account, once it's known (without
// overwriting anything already typed).
watch(
  [user, profile],
  () => {
    const f = form.value
    if (!f.email && user.value?.email) f.email = user.value.email
    if (!f.name && profile.value?.full_name) f.name = profile.value.full_name
    if (!f.organization && profile.value?.company) f.organization = profile.value.company
    if (!f.country && profile.value?.country) f.country = profile.value.country
  },
  { immediate: true },
)

const bySlug = computed(() => new Map(products.value.map((p) => [p.slug, p])))

interface Row {
  product: Product
  editions: string[]
  tierEditions: string[]
  // Set when another item in the cart is a bundle that already includes
  // it, so it's listed as covered rather than bought or requested twice.
  coveredBy: string | null
  // Set instead when that bundle has to be requested while this item can
  // be paid for now: the item stays in Buy Now, with a note.
  alsoIn: string | null
}

function tierOf(product: Product) {
  if (product.topic) return undefined
  return TIERS.find((t) => t.tier === (product.tier ?? 'professional'))
}

// A tier without an edition choice always covers all its editions,
// whatever an older cart saved.
function editionsOf(product: Product, saved: string[]) {
  const tierInfo = tierOf(product)
  return tierInfo && !tierInfo.chooseEditions ? tierInfo.editions : saved
}

// Bought now: priced in Stripe and for the current edition only. June 2027
// (or both) is requested, and quoted with the subscription saving.
function soldNow(product: Product, editions: string[]) {
  return Boolean(prices.value[product.slug]) && isCurrentEditionOnly(editions)
}

const rows = computed<Row[]>(() => {
  const saved = new Map(cart.items.value.map((item) => [item.slug, item.editions]))
  return cart.items.value.flatMap((item) => {
    const product = bySlug.value.get(item.slug)
    if (!product) return []
    const editions = editionsOf(product, item.editions)
    const tierInfo = tierOf(product)
    const bundleIds = bundlesByItemId.value.get(product.id) ?? []
    // Only a bundle of the same tier counts: an Enterprise bundle is
    // requested, not bought, so it shouldn't hide a Pro item paid now.
    const bundle = products.value.find(
      (p) => bundleIds.includes(p.id) && saved.has(p.slug) && p.tier === product.tier,
    )
    // Nor should a Pro bundle that can only be requested: adding it used
    // to take the report out of Buy Now, leaving nothing to pay for.
    const keepsBuying =
      !!bundle &&
      soldNow(product, editions) &&
      !soldNow(bundle, editionsOf(bundle, saved.get(bundle.slug) ?? []))
    return [
      {
        product,
        editions,
        tierEditions: tierInfo?.chooseEditions ? tierInfo.editions : [],
        coveredBy: bundle && !keepsBuying ? bundle.name : null,
        alsoIn: bundle && keepsBuying ? bundle.name : null,
      },
    ]
  })
})

const ownedRows = computed(() => rows.value.filter((r) => ownedIds.value.has(r.product.id)))
const activeRows = computed(() =>
  rows.value.filter((r) => !ownedIds.value.has(r.product.id) && !r.coveredBy),
)
const coveredRows = computed(() =>
  rows.value.filter((r) => !ownedIds.value.has(r.product.id) && r.coveredBy),
)
function buysNow(r: Row) {
  return soldNow(r.product, r.editions)
}
const buyRows = computed(() => activeRows.value.filter(buysNow))
const requestRows = computed(() => activeRows.value.filter((r) => !buysNow(r)))

// Subtotal of the list prices, with the fee shown beside it like on
// Publications - or the fee-inclusive total if any item can't be split.
const subtotal = computed(() => {
  const list = buyRows.value.map((r) => prices.value[r.product.slug]!)
  if (list.length === 0) return null
  const currency = list[0]!.currency
  if (!currency || list.some((p) => p.currency !== currency || p.amount === null)) return null
  const canSplit = list.every((p) => p.listAmount !== null && p.feePercent === list[0]!.feePercent)
  return {
    list: canSplit ? formatCents(list.reduce((sum, p) => sum + p.listAmount!, 0), currency) : null,
    feePercent: canSplit ? list[0]!.feePercent : null,
    total: formatCents(list.reduce((sum, p) => sum + p.amount!, 0), currency),
  }
})

function editionsText(row: Pick<Row, 'editions'>) {
  return row.editions.map(editionLabel).join(' and ')
}

function setEditions(slug: string, editions: string[]) {
  cart.setEditions(slug, editions)
}

// Pay-first checkout: signed out, Check Out goes straight to Stripe, which
// asks for the buyer's email and the name for the license (see paysFirst
// in PublicationsView). Only when every item to pay for allows it.
const paysFirst = computed(
  () =>
    buyRows.value.length > 0 &&
    buyRows.value.every((r) => prices.value[r.product.slug]?.guestCheckout),
)

async function checkout() {
  checkoutError.value = ''
  if (user.value) {
    await ensureProfileLoaded()
    if (!isProfileComplete()) {
      router.push({ path: '/complete-profile', query: { redirect: '/cart' } })
      return
    }
  }
  checkingOut.value = true
  const { data, error } = await supabase.functions.invoke('create-checkout-session', {
    body: { slugs: buyRows.value.map((r) => r.product.slug) },
  })
  if (error || !data?.url) {
    let body: { error?: string; code?: string } | null = null
    if (error instanceof FunctionsHttpError) body = await error.context.json().catch(() => null)
    checkingOut.value = false
    if (body?.code === 'profile_incomplete') {
      router.push({ path: '/complete-profile', query: { redirect: '/cart' } })
      return
    }
    // Pay-first was switched off since the page loaded: sign up first.
    if (!user.value && error instanceof FunctionsHttpError && error.context.status === 401) {
      router.push({ path: '/signup', query: { redirect: '/cart' } })
      return
    }
    checkoutError.value =
      body?.error || `We couldn't start checkout. Please try again, or email ${CONTACT_EMAIL}.`
    return
  }
  goToCheckout(data.url)
}

// "Bilateral Remittance Matrix (December 2026)"; a topic has no editions.
function requestLine(r: Row) {
  return r.product.topic ? r.product.name : `${r.product.name} (${editionsText(r)})`
}

// The fallback when the request can't be sent from the page: the same
// request as an email from the visitor's own email app.
const requestMailto = computed(() => {
  const f = form.value
  const lines = [
    'Hello Ratha Global,',
    '',
    "I'd like to request a price for:",
    ...requestRows.value.map((r) => `- ${requestLine(r)}`),
    '',
    `Name: ${f.name}`,
    `Email: ${f.email}`,
    `Organization: ${f.organization}`,
    `Country: ${f.country}`,
  ]
  if (f.users) lines.push(`Named users: ${f.users}`)
  if (f.notes.trim()) lines.push('', f.notes.trim())
  lines.push('', 'Thank you,', f.name)
  const subject = `Price request: ${requestRows.value.map((r) => r.product.name).join(', ')}`
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`
})

const hasEnterpriseRequest = computed(() =>
  requestRows.value.some((r) => r.product.tier === 'enterprise'),
)

// Sends the request from the page. Only once we've been told it went out
// are the items taken off the cart and the visitor told it's sent; on any
// failure they keep everything and are offered the email instead.
async function sendRequest() {
  if (sending.value) return
  sendFailed.value = false
  sending.value = true
  const f = form.value
  const { data, error } = await supabase.functions.invoke('request-price', {
    body: {
      name: f.name,
      email: f.email,
      organization: f.organization,
      country: f.country,
      users: hasEnterpriseRequest.value && f.users ? Number(f.users) : null,
      notes: f.notes,
      website: website.value,
      items: requestRows.value.map((r) => ({
        slug: r.product.slug,
        editions: r.product.topic ? [] : r.editions,
      })),
    },
  })
  sending.value = false
  if (error || !data?.ok) {
    sendFailed.value = true
    return
  }
  sentTo.value = f.email
  cart.remove(requestRows.value.map((r) => r.product.slug))
  form.value = { ...f, users: '', notes: '' }
}
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="cart-title">
      <div class="content-container">
        <p class="eyebrow">Publications</p>
        <h1 id="cart-title">Your Cart</h1>

        <p v-if="cancelled" class="cart-notice">
          Checkout cancelled. You haven't been charged; your cart is as you left it.
        </p>

        <div v-if="sentTo" class="cart-notice cart-sent" role="status">
          <p class="cart-sent-title">Request Sent</p>
          <p>
            Thank you. We'll reply to <strong>{{ sentTo }}</strong> with pricing and next steps.
          </p>
        </div>

        <p v-if="loading">Loading…</p>
        <p v-else-if="loadError" class="form-error" role="alert">{{ loadError }}</p>
        <template v-else-if="rows.length === 0">
          <p v-if="!sentTo">Your cart is empty.</p>
          <RouterLink to="/publications" class="cart-text-link"
            >Browse Reports &amp; Data<span aria-hidden="true">&nbsp;&rarr;</span></RouterLink
          >
        </template>
        <template v-else>
          <section v-if="buyRows.length" class="cart-section" aria-labelledby="cart-buy-title">
            <h2 id="cart-buy-title" class="cart-section-title">Buy Now</h2>
            <p class="cart-section-intro">Paid by card through Stripe, then ready to download.</p>
            <ul class="cart-list">
              <li v-for="row in buyRows" :key="row.product.slug" class="cart-row">
                <div class="cart-row-main">
                  <p class="cart-item-name">{{ row.product.name }}</p>
                  <p class="cart-item-meta">{{ editionsText(row) }} &middot; 1 named user</p>
                  <p v-if="row.alsoIn" class="cart-item-meta">
                    Also part of the {{ row.alsoIn }} you're requesting below.
                  </p>
                </div>
                <p class="cart-item-price">
                  <template v-if="prices[row.product.slug]?.list">
                    {{ prices[row.product.slug]?.list }}
                    <span class="cart-price-fee"
                      >+ {{ prices[row.product.slug]?.feePercent }}% payment service fee</span
                    >
                  </template>
                  <template v-else>{{ prices[row.product.slug]?.total }}</template>
                </p>
                <button type="button" class="cart-remove" @click="cart.remove(row.product.slug)">
                  Remove
                </button>
              </li>
            </ul>
            <div class="cart-summary">
              <p v-if="subtotal" class="cart-subtotal">
                Subtotal
                <strong>{{ subtotal.list ?? subtotal.total }}</strong>{{ ' ' }}<span v-if="subtotal.list" class="cart-price-fee"
                  >+ {{ subtotal.feePercent }}% payment service fee</span
                >
                <span v-else class="cart-price-terms">Includes payment service fees</span>
                <span v-if="subtotal.list" class="cart-total"
                  >Total charged to your card: <strong>{{ subtotal.total }}</strong></span
                >
              </p>
              <template v-if="user">
                <button
                  type="button"
                  class="button cart-cta"
                  :disabled="checkingOut"
                  @click="checkout"
                >
                  {{ checkingOut ? 'Starting checkout…' : 'Check Out' }}
                </button>
              </template>
              <div v-else-if="paysFirst" class="cart-auth">
                <button
                  type="button"
                  class="button cart-cta"
                  :disabled="checkingOut"
                  @click="checkout"
                >
                  {{ checkingOut ? 'Starting checkout…' : 'Check Out' }}
                </button>
                <RouterLink :to="{ path: '/login', query: { redirect: '/cart' } }" class="cart-text-link"
                  >Have an account? Log In<span aria-hidden="true">&nbsp;&rarr;</span></RouterLink
                >
              </div>
              <div v-else class="cart-auth">
                <RouterLink
                  :to="{ path: '/signup', query: { redirect: '/cart' } }"
                  class="button cart-cta"
                  >Sign Up to Check Out</RouterLink
                >
                <RouterLink :to="{ path: '/login', query: { redirect: '/cart' } }" class="cart-text-link"
                  >Log In<span aria-hidden="true">&nbsp;&rarr;</span></RouterLink
                >
              </div>
              <p v-if="checkoutError" class="form-error" role="alert">{{ checkoutError }}</p>
            </div>
          </section>

          <section
            v-if="requestRows.length"
            class="cart-section"
            aria-labelledby="cart-request-title"
          >
            <h2 id="cart-request-title" class="cart-section-title">Request a Price</h2>
            <p class="cart-section-intro">
              Not sold online. Fill in the form and we'll reply by email with pricing and next
              steps. No account needed.
            </p>
            <ul class="cart-list">
              <li v-for="row in requestRows" :key="row.product.slug" class="cart-row">
                <div class="cart-row-main">
                  <p class="cart-item-name">{{ row.product.name }}</p>
                  <EditionTabs
                    v-if="row.tierEditions.length > 1"
                    :model-value="row.editions"
                    :editions="row.tierEditions"
                    :label="`${row.product.name} editions`"
                    :discount-percent="SUBSCRIPTION_DISCOUNT_PERCENT"
                    class="cart-item-editions"
                    @update:model-value="setEditions(row.product.slug, $event)"
                  />
                  <p v-else-if="!row.product.topic" class="cart-item-meta">
                    {{ editionsText(row) }}
                  </p>
                </div>
                <button type="button" class="cart-remove" @click="cart.remove(row.product.slug)">
                  Remove
                </button>
              </li>
            </ul>

            <form class="cart-request-form" @submit.prevent="sendRequest">
              <div class="cart-form-grid">
                <label>
                  Full name
                  <input v-model="form.name" type="text" required autocomplete="name" />
                </label>
                <label>
                  Email
                  <input v-model="form.email" type="email" required autocomplete="email" />
                </label>
                <label>
                  Organization
                  <input v-model="form.organization" type="text" required autocomplete="organization" />
                </label>
                <label>
                  Country
                  <input v-model="form.country" type="text" required autocomplete="country-name" />
                </label>
                <label v-if="hasEnterpriseRequest">
                  Named users (up to 10)
                  <input v-model="form.users" type="number" min="1" max="10" inputmode="numeric" />
                </label>
              </div>
              <label class="cart-notes">
                Anything else (optional)
                <textarea v-model="form.notes" rows="3" />
              </label>
              <!-- Not for people: hidden from sight and from screen readers. -->
              <div class="cart-form-extra" aria-hidden="true">
                <label>
                  Website
                  <input v-model="website" type="text" tabindex="-1" autocomplete="off" />
                </label>
              </div>
              <button type="submit" class="button cart-cta" :disabled="sending">
                {{ sending ? 'Sending…' : 'Send Request' }}
              </button>
              <p class="cart-section-intro">We'll reply to the email address you give above.</p>
            </form>
            <div v-if="sendFailed" class="cart-notice" role="alert">
              <p>
                We couldn't send your request from this page. Please try again, or
                <a :href="requestMailto">send it as an email</a> to {{ CONTACT_EMAIL }}.
              </p>
            </div>
          </section>

          <section v-if="coveredRows.length || ownedRows.length" class="cart-section cart-quiet">
            <ul class="cart-list">
              <li v-for="row in coveredRows" :key="row.product.slug" class="cart-row">
                <div class="cart-row-main">
                  <p class="cart-item-name">{{ row.product.name }}</p>
                  <p class="cart-item-meta">Already included in {{ row.coveredBy }}, also in your cart.</p>
                </div>
                <button type="button" class="cart-remove" @click="cart.remove(row.product.slug)">
                  Remove
                </button>
              </li>
              <li v-for="row in ownedRows" :key="row.product.slug" class="cart-row">
                <div class="cart-row-main">
                  <p class="cart-item-name">{{ row.product.name }}</p>
                  <p class="cart-item-meta">
                    You already own this.
                    <RouterLink to="/account/owned">Open it in Your Products</RouterLink>.
                  </p>
                </div>
                <button type="button" class="cart-remove" @click="cart.remove(row.product.slug)">
                  Remove
                </button>
              </li>
            </ul>
          </section>

          <RouterLink to="/publications" class="cart-text-link"
            >Keep Browsing<span aria-hidden="true">&nbsp;&rarr;</span></RouterLink
          >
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
  max-width: 52rem;
  margin: 0 auto;
}

/* Nested sections inside the page's own section: no extra gutters. */
.cart-section {
  margin-top: 1.5rem;
  padding: 1.75rem 0 0;
  border-top: 1px solid var(--rule);
}

.cart-section-title {
  margin: 0 0 0.35rem;
  font-size: 1.3rem;
}

.cart-section-title::after {
  display: none;
}

.cart-section-intro {
  margin: 0 0 1rem;
  color: var(--color-moss);
  font-size: 0.9rem;
  line-height: 1.5;
}

.cart-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.cart-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.5rem 1.25rem;
  padding: 1rem 0;
  border-top: 1px solid var(--rule-soft);
}

.cart-row:first-child {
  border-top: none;
  padding-top: 0.25rem;
}

.cart-row-main {
  flex: 1 1 18rem;
  min-width: 0;
}

.cart-item-name {
  margin: 0;
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: 1.1rem;
}

.cart-item-meta {
  margin: 0.2rem 0 0;
  color: var(--color-moss);
  font-size: 0.85rem;
}

.cart-item-editions {
  margin-top: 0.5rem;
}

.cart-item-price {
  margin: 0;
  font-weight: 700;
  font-size: 1.1rem;
}

.cart-price-fee {
  margin-left: 0.3rem;
  color: var(--color-brass);
  font-size: 0.8rem;
  font-weight: 400;
}

.cart-price-terms {
  margin-left: 0.3rem;
  color: var(--color-moss);
  font-size: 0.8rem;
  font-weight: 400;
}

.cart-remove,
.cart-link-button {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-moss);
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
  text-decoration: underline;
}

.cart-link-button {
  color: var(--color-terracotta);
  font-weight: 700;
  text-decoration: none;
}

.cart-remove:hover,
.cart-remove:focus-visible,
.cart-link-button:hover,
.cart-link-button:focus-visible {
  color: var(--color-terracotta);
}

.cart-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.5rem;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--rule);
}

.cart-subtotal {
  margin: 0;
  flex: 1 1 auto;
}

.cart-subtotal strong {
  margin-left: 0.4rem;
  font-size: 1.2rem;
}

/* What the card is charged, fee included, on its own line under the
   subtotal. */
.cart-total {
  display: block;
  margin-top: 0.25rem;
  color: var(--color-text-soft);
  font-size: 0.9rem;
}

.cart-subtotal .cart-total strong {
  margin-left: 0.2rem;
  font-size: 1rem;
}

.cart-auth {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.cart-cta {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
}

.cart-cta:hover,
.cart-cta:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
}

.cart-cta:disabled {
  opacity: 0.6;
  cursor: default;
}

.cart-text-link {
  display: inline-block;
  margin-top: 1.5rem;
  font-weight: 700;
  text-decoration: none;
}

.cart-auth .cart-text-link {
  margin-top: 0;
}

.cart-request-form {
  margin-top: 1rem;
}

.cart-form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: 0.75rem 1.25rem;
}

.cart-request-form label {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.9rem;
}

.cart-request-form input,
.cart-request-form textarea {
  padding: 0.5rem 0.6rem;
  border: 1px solid var(--rule-strong);
  background: var(--color-surface);
  color: var(--color-ink);
  font: inherit;
}

.cart-notes {
  margin: 0.75rem 0 1rem;
}

.cart-request-form .cart-section-intro {
  margin-top: 0.6rem;
}

.cart-notice {
  margin-top: 1rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-moss);
  color: var(--color-moss);
}

.cart-notice p {
  margin: 0 0 0.5rem;
}

.cart-notice p:last-child {
  margin-bottom: 0;
}

.cart-sent-title {
  font-weight: 700;
}

/* The field people never see (see `website` in the script). */
.cart-form-extra {
  position: absolute;
  left: -9999px;
  width: 1px;
  height: 1px;
  overflow: hidden;
}

.cart-quiet .cart-item-name {
  color: var(--color-moss);
}

.form-error {
  color: var(--color-terracotta);
}
</style>
