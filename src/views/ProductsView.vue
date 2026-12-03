<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { useCart } from '../composables/useCart'

interface Product {
  id: string
  name: string
  description: string | null
}

const route = useRoute()
const router = useRouter()
const { user } = useAuth()
const { isInCart, toggleInCart, clearCart } = useCart()
const products = ref<Product[]>([])
const ownedIds = ref<Set<string>>(new Set())
const priceCentsById = ref<Map<string, number>>(new Map())
const loading = ref(true)
const error = ref('')

const priceFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
})

// Re-run after a Stripe redirect back (see checkoutStatus below) to pick
// up the purchase the webhook just recorded, without re-fetching the
// product catalog itself.
async function loadOwnedAndPrices() {
  if (!user.value) return
  const [{ data: owned }, { data: prices }] = await Promise.all([
    supabase.from('purchases').select('product_id').eq('user_id', user.value.id),
    // RLS restricts this table to signed-in users (see schema.sql) - a
    // signed-out visitor can't fetch a price here even by calling the
    // API directly, so this query only ever runs once we know we're
    // authenticated.
    supabase.from('product_prices').select('product_id, price_cents'),
  ])
  ownedIds.value = new Set((owned ?? []).map((row) => row.product_id))
  priceCentsById.value = new Map((prices ?? []).map((row) => [row.product_id, row.price_cents]))
}

// Stripe redirects here with ?checkout=success|cancelled after
// create-checkout-session's success_url/cancel_url. The purchase itself is
// recorded by the stripe-webhook function, not this redirect, so it can
// lag slightly behind - loadOwnedAndPrices() picks it up once the webhook
// has caught up, and failing that a manual refresh will.
const checkoutStatus = ref<'success' | 'cancelled' | null>(
  route.query.checkout === 'success' || route.query.checkout === 'cancelled'
    ? route.query.checkout
    : null,
)

onMounted(async () => {
  if (checkoutStatus.value) {
    // Drop the query param so reloading or navigating back doesn't
    // re-show the banner.
    router.replace({ path: route.path })
  }
  if (checkoutStatus.value === 'success') {
    // Only on success - a cancelled checkout should leave the cart intact
    // so the person can just try again.
    clearCart()
  }

  const { data, error: queryError } = await supabase
    .from('products')
    .select('id, name, description')
    .order('name')

  if (queryError) {
    error.value = queryError.message
  } else {
    products.value = data ?? []
  }

  await loadOwnedAndPrices()
  loading.value = false
})

function isOwned(productId: string) {
  return ownedIds.value.has(productId)
}

function priceLabel(productId: string) {
  const cents = priceCentsById.value.get(productId)
  return cents === undefined ? null : priceFormatter.format(cents / 100)
}

function purchaseMailto(name: string) {
  const subject = `Purchase inquiry – ${name}`
  const body = `Hi Ratha Global team,\n\nI'd like to purchase ${name}. Could you send pricing and next steps?\n\nThanks,`
  return `mailto:contact@rathaglobal.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

function contactMailto(name: string) {
  const subject = `Access inquiry – ${name}`
  const body = `Hi Ratha Global team,\n\nI'd like to access ${name}. Could you send pricing and next steps?\n\nThanks,`
  return `mailto:contact@rathaglobal.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

function purchasableInCart(productId: string) {
  // Defensive against stale cart state (e.g. a product that's since been
  // removed from the catalog, or bought from another tab) - checkoutCart()
  // and the cart summary below both read this, not cartIds directly.
  return isInCart(productId) && !isOwned(productId) && priceLabel(productId) !== null
}

const cartProducts = computed(() => products.value.filter((p) => purchasableInCart(p.id)))
const cartTotalCents = computed(() =>
  cartProducts.value.reduce((sum, p) => sum + (priceCentsById.value.get(p.id) ?? 0), 0),
)

// The cart checks out as one Stripe Checkout Session covering every item,
// via the `create-checkout-session` Supabase Edge Function (not yet built
// the first time this runs - see schema.sql's product_prices table for the
// prices it reads). Until that function is deployed, invoking it 404s and
// this falls back to the same contact email the other non-self-serve items
// use.
const cartCheckoutPending = ref(false)
const cartCheckoutError = ref('')

async function checkoutCart() {
  cartCheckoutError.value = ''
  cartCheckoutPending.value = true
  try {
    const { data, error: invokeError } = await supabase.functions.invoke<{ url?: string }>(
      'create-checkout-session',
      { body: { productIds: cartProducts.value.map((p) => p.id) } },
    )
    if (invokeError) throw invokeError
    const url = data?.url
    if (!url) throw new Error('Checkout session had no redirect URL')
    window.location.href = url
  } catch {
    cartCheckoutError.value = "Checkout isn't set up yet."
    cartCheckoutPending.value = false
  }
}

const loggedIn = computed(() => Boolean(user.value))

type SortOption = 'price-asc' | 'price-desc' | 'name'

const sortOptions: { value: SortOption; label: string }[] = [
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'name', label: 'Name' },
]
const sortBy = ref<SortOption>('price-asc')

const sortedProducts = computed(() => {
  const list = [...products.value]

  if (sortBy.value === 'name') {
    return list.sort((a, b) => a.name.localeCompare(b.name))
  }

  const direction = sortBy.value === 'price-asc' ? 1 : -1
  return list.sort((a, b) => {
    // Contact-only items (Enterprise, no price row) have no listed price,
    // but they're the top tier - treat them as the highest price rather
    // than always sorting last, so they land at the end when sorting low
    // to high and at the front when sorting high to low.
    const priceA = priceCentsById.value.get(a.id) ?? Infinity
    const priceB = priceCentsById.value.get(b.id) ?? Infinity
    if (priceA === Infinity && priceB === Infinity) return a.name.localeCompare(b.name)
    return (priceA - priceB) * direction
  })
})
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="products-title">
      <div class="content-container">
        <p class="eyebrow">Products</p>
        <h1 id="products-title">Reports &amp; data</h1>
        <p>
          Purchase access to Ratha Global's reports and data. See the
          <RouterLink to="/subscribe">Global Remittances Report &amp; Database</RouterLink>
          page for full details. Open Access to the report itself is free for everyone and doesn't
          require an account.
        </p>

        <p v-if="checkoutStatus === 'success'" class="checkout-banner checkout-banner-success">
          Payment received - thanks! It can take a minute to show up as owned below; refresh if you
          don't see it yet.
        </p>
        <p v-else-if="checkoutStatus === 'cancelled'" class="checkout-banner">
          Checkout was cancelled - you haven't been charged.
        </p>

        <p v-if="loading">Loading…</p>
        <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="products.length === 0">No products are available right now.</p>
        <template v-else>
          <div class="product-sort">
            <label for="product-sort">Sort by</label>
            <select id="product-sort" v-model="sortBy">
              <option v-for="option in sortOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
          </div>

          <div class="product-list">
            <div v-for="product in sortedProducts" :key="product.id" class="product-card">
              <div class="product-card-header">
                <h2 class="product-name">{{ product.name }}</h2>
                <p v-if="isOwned(product.id)" class="product-owned-tag">Owned</p>
              </div>
              <p v-if="product.description" class="product-description">
                {{ product.description }}
              </p>

              <p v-if="loggedIn && priceLabel(product.id)" class="product-price">
                {{ priceLabel(product.id) }}
              </p>

              <RouterLink
                v-if="isOwned(product.id)"
                to="/account/owned"
                class="button product-secondary-cta"
              >
                View in your account
              </RouterLink>
              <a
                v-else-if="loggedIn && !priceLabel(product.id)"
                class="button product-secondary-cta"
                :href="contactMailto(product.name)"
                >Contact us</a
              >
              <button
                v-else-if="loggedIn && priceLabel(product.id)"
                type="button"
                class="button"
                :class="isInCart(product.id) ? 'product-secondary-cta' : 'product-cta'"
                @click="toggleInCart(product.id)"
              >
                {{ isInCart(product.id) ? 'Remove from cart' : 'Add to cart' }}
              </button>
              <a v-else class="button product-cta" :href="purchaseMailto(product.name)">Purchase</a>
            </div>
          </div>

          <div v-if="loggedIn && cartProducts.length > 0" class="cart-summary">
            <h2 class="cart-summary-title">Cart ({{ cartProducts.length }})</h2>
            <ul class="cart-summary-list">
              <li v-for="product in cartProducts" :key="product.id" class="cart-summary-row">
                <span>{{ product.name }}</span>
                <span>{{ priceLabel(product.id) }}</span>
                <button
                  type="button"
                  class="cart-summary-remove"
                  aria-label="Remove from cart"
                  @click="toggleInCart(product.id)"
                >
                  &times;
                </button>
              </li>
            </ul>
            <p class="cart-summary-total">
              Total: {{ priceFormatter.format(cartTotalCents / 100) }}
            </p>
            <button
              type="button"
              class="button product-cta"
              :disabled="cartCheckoutPending"
              @click="checkoutCart"
            >
              {{ cartCheckoutPending ? 'Redirecting…' : 'Checkout' }}
            </button>
            <p v-if="cartCheckoutError" class="form-error product-checkout-error" role="alert">
              {{ cartCheckoutError }} <a href="mailto:contact@rathaglobal.com">Contact us</a> to buy
              instead.
            </p>
          </div>
        </template>

        <p v-if="!loading && !loggedIn" class="products-note">
          <RouterLink to="/login">Log in</RouterLink> or
          <RouterLink to="/signup">create an account</RouterLink>
          to track your purchases and access owned reports and data.
        </p>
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
  max-width: 48rem;
  margin: 0 auto;
}

#products-title {
  margin-bottom: 1.5rem;
}

.product-sort {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 1.5rem;
}

.product-sort label {
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.75rem;
}

.product-sort select {
  padding: 0.4rem 0.6rem;
  border: 1px solid rgba(168, 137, 88, 0.35);
  border-radius: 0;
  background: var(--color-paper);
  color: var(--color-ink);
  font: inherit;
  font-size: 0.9rem;
}

.product-sort select:focus-visible {
  outline: 2px solid var(--color-terracotta);
  outline-offset: 1px;
}

.product-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: 1.5rem;
  margin-top: 1rem;
}

/* Same layered hover lift used by the home page's post cards (HomeView.vue
   .latest-post-card/.featured-post-card) - a soft lift + shadow instead of
   a flat bordered box sitting dead on the page. */
.product-card {
  display: flex;
  flex-direction: column;
  padding: 1.5rem;
  border: 1px solid rgba(168, 137, 88, 0.35);
  background: var(--color-paper);
  box-shadow: 0 0 0 rgba(0, 0, 0, 0);
  transition:
    transform 0.25s ease,
    border-color 0.25s ease,
    box-shadow 0.25s ease;
}

.product-card:hover,
.product-card:focus-within {
  transform: translateY(-3px);
  border-color: var(--color-terracotta);
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.03),
    0 3px 8px rgba(0, 0, 0, 0.05),
    0 10px 20px rgba(0, 0, 0, 0.06);
}

.product-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
}

.product-name {
  margin: 0 0 0.5rem;
  font-size: 1.25rem;
}

.product-name::after {
  display: none;
}

/* Quiet moss-bordered tag, matching the eyebrow/column-label convention
   used elsewhere on the site for small uppercase status labels. */
.product-owned-tag {
  flex-shrink: 0;
  margin: 0.15rem 0 0;
  padding: 0.2rem 0.55rem;
  border: 1px solid var(--color-moss);
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.68rem;
}

/* Grows to fill the card so every card's button lands at the same height
   regardless of how long its description runs. */
.product-description {
  flex: 1;
  margin: 0;
}

.product-price {
  margin: 0.75rem 0 0;
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: 1.3rem;
}

.product-cta {
  align-self: flex-start;
  margin-top: 0.75rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
}

.product-cta:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

.product-cta:hover,
.product-cta:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
}

/* Deliberately left on the plain `.button` look (paper/indigo, brass
   border) rather than the terracotta fill above - used for a link back to
   content already owned, or a contact-only item with no price to commit
   to, neither of which should compete with .product-cta's "buy this now"
   for attention. */
.product-secondary-cta {
  align-self: flex-start;
  margin-top: 0.75rem;
}

.products-note {
  margin-top: 2rem;
  font-size: 0.9rem;
  color: var(--color-moss);
}

.form-error {
  color: var(--color-terracotta);
}

.product-checkout-error {
  margin: 0.5rem 0 0;
  font-size: 0.85rem;
}

.checkout-banner {
  margin: 1.25rem 0 0;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-moss);
  color: var(--color-moss);
  font-size: 0.9rem;
}

.checkout-banner-success {
  border-color: var(--color-terracotta);
  color: var(--color-ink);
}

.cart-summary {
  max-width: 24rem;
  margin: 2rem 0 0 auto;
  padding: 1.5rem;
  border: 1px solid var(--color-terracotta);
  background: var(--color-paper);
}

.cart-summary-title {
  margin: 0 0 1rem;
  font-size: 1.1rem;
}

.cart-summary-title::after {
  display: none;
}

.cart-summary-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0 0 1rem;
  padding: 0;
  list-style: none;
}

.cart-summary-row {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  font-size: 0.9rem;
}

.cart-summary-row span:first-child {
  flex: 1;
}

.cart-summary-remove {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-moss);
  font-size: 1.1rem;
  line-height: 1;
  cursor: pointer;
}

.cart-summary-remove:hover,
.cart-summary-remove:focus-visible {
  color: var(--color-terracotta);
}

.cart-summary-total {
  margin: 0 0 1rem;
  font-family: var(--font-serif);
  font-size: 1.1rem;
  font-weight: 700;
}
</style>
