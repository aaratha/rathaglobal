<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'

type Tier = 'open' | 'professional' | 'enterprise'

interface Product {
  id: string
  slug: string
  name: string
  description: string | null
  content_url: string | null
  tier: Tier | null
  stripe_price_id: string | null
}

const TIER_COLUMNS: { tier: Tier; label: string; sublabel: string }[] = [
  { tier: 'open', label: 'Open Access', sublabel: 'Free for everyone' },
  { tier: 'professional', label: 'Professional', sublabel: '1 named user' },
  { tier: 'enterprise', label: 'Enterprise', sublabel: 'Up to 10 named users' },
]

const route = useRoute()
const { user } = useAuth()
const products = ref<Product[]>([])
const ownedIds = ref<Set<string>>(new Set())
const loading = ref(true)
const error = ref('')
const buying = ref<string | null>(null)
const buyError = ref('')
// route.query.checkout is read once on mount, not watched - the query
// string only ever gets here as the landing page of a Stripe redirect, so
// there's nothing to react to after the initial render.
const checkoutNotice = ref<'success' | 'cancelled' | null>(
  route.query.checkout === 'success' || route.query.checkout === 'cancelled'
    ? route.query.checkout
    : null,
)

onMounted(async () => {
  const { data, error: queryError } = await supabase
    .from('products')
    .select('id, slug, name, description, content_url, tier, stripe_price_id')
    .order('name')

  if (queryError) {
    error.value = queryError.message
  } else {
    products.value = data ?? []
  }

  if (user.value) {
    const { data: owned } = await supabase
      .from('purchases')
      .select('product_id')
      .eq('user_id', user.value.id)
    ownedIds.value = new Set((owned ?? []).map((row) => row.product_id))
  }

  loading.value = false
})

function isOwned(productId: string) {
  return ownedIds.value.has(productId)
}

function contactMailto(name: string) {
  const subject = `Access inquiry – ${name}`
  const body = `Hi Ratha Global team,\n\nI'd like to access ${name}. Could you send pricing and next steps?\n\nThanks,`
  return `mailto:contact@rathaglobal.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

// Redirects to Stripe-hosted Checkout - the actual purchases row only
// ever gets created by stripe-webhook once Stripe confirms payment, never
// by this function or by the redirect back, so "Owned" may take a few
// seconds to show up after a successful payment (see checkoutNotice).
async function buyNow(product: Product) {
  buying.value = product.slug
  buyError.value = ''
  const { data, error: invokeError } = await supabase.functions.invoke('create-checkout-session', {
    body: { slug: product.slug },
  })
  if (invokeError || !data?.url) {
    buyError.value = data?.error || invokeError?.message || 'Could not start checkout.'
    buying.value = null
    return
  }
  window.location.href = data.url
}

// Ungrouped/unrecognized tiers fall back to 'professional' rather than
// disappearing, so a product never silently drops off the page just for
// missing a tier value.
const columns = computed(() =>
  TIER_COLUMNS.map((column) => {
    const tierProducts = products.value.filter((p) =>
      column.tier === 'professional'
        ? p.tier === 'professional' || !p.tier
        : p.tier === column.tier,
    )
    // The bundle isn't a product row of its own - the column's items
    // below already are what's in it, so it's represented by the column
    // as a whole (lead description + one CTA) rather than listed again
    // alongside them.
    const bundle = tierProducts.find((p) => p.slug === `${column.tier}-bundle`) ?? null
    return {
      ...column,
      bundle,
      products: tierProducts.filter((p) => p !== bundle),
    }
  }),
)
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="products-title">
      <div class="content-container">
        <p class="eyebrow">Products</p>
        <h1 id="products-title">Reports &amp; data</h1>
        <p>
          The Open Access report below is free - your account gets access to it automatically. See
          the <RouterLink to="/subscribe">Global Remittances Report &amp; Database</RouterLink>
          page for full bundle details, or request any other item via email.
        </p>

        <p v-if="checkoutNotice === 'success'" class="checkout-notice">
          Payment received — this can take a few seconds to show as owned below; refresh if it's not
          here yet.
        </p>
        <p v-else-if="checkoutNotice === 'cancelled'" class="checkout-notice">
          Checkout cancelled — nothing was charged.
        </p>
        <p v-if="buyError" class="form-error" role="alert">{{ buyError }}</p>

        <p v-if="loading">Loading…</p>
        <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="products.length === 0">No products are available right now.</p>
        <div v-else class="product-board-wrap">
          <div class="product-board">
            <div v-for="column in columns" :key="column.tier" class="product-column">
              <div class="product-column-header">
                <h2 class="product-column-title">{{ column.label }}</h2>
                <p class="product-column-sublabel">{{ column.sublabel }}</p>
              </div>

              <p v-if="!column.bundle && column.products.length === 0" class="product-column-empty">
                Nothing listed here yet.
              </p>
              <template v-else-if="column.products.length > 0">
                <p v-if="column.bundle" class="product-column-sublist-label">Included in bundle</p>
                <div class="product-column-list">
                  <div v-for="product in column.products" :key="product.id" class="product-item">
                    <div class="product-item-header">
                      <h3 class="product-name">{{ product.name }}</h3>
                      <p v-if="product.tier === 'open'" class="product-open-access-tag">
                        Open access
                      </p>
                      <p v-else-if="isOwned(product.id)" class="product-owned-tag">Owned</p>
                    </div>
                    <p v-if="product.description" class="product-description">
                      {{ product.description }}
                    </p>

                    <RouterLink
                      v-if="product.content_url"
                      :to="`/products/${product.slug}`"
                      class="button product-cta"
                    >
                      Preview &amp; download
                    </RouterLink>
                    <RouterLink
                      v-else-if="isOwned(product.id)"
                      to="/account/owned"
                      class="product-text-link"
                    >
                      View in your account<span class="product-text-link-arrow" aria-hidden="true"
                        >&nbsp;&rarr;</span
                      >
                    </RouterLink>
                    <button
                      v-else-if="product.stripe_price_id"
                      type="button"
                      class="button product-cta"
                      :disabled="buying === product.slug"
                      @click="buyNow(product)"
                    >
                      {{ buying === product.slug ? 'Starting checkout…' : 'Buy now' }}
                    </button>
                    <RouterLink
                      v-else-if="product.tier === 'open'"
                      to="/signup"
                      class="product-text-link"
                    >
                      Sign up for free access<span
                        class="product-text-link-arrow"
                        aria-hidden="true"
                        >&nbsp;&rarr;</span
                      >
                    </RouterLink>
                    <a v-else class="product-text-link" :href="contactMailto(product.name)"
                      >Request individually<span class="product-text-link-arrow" aria-hidden="true"
                        >&nbsp;&rarr;</span
                      ></a
                    >
                  </div>
                </div>
              </template>

              <div v-if="column.bundle" class="product-column-bundle">
                <RouterLink
                  v-if="isOwned(column.bundle.id)"
                  to="/account/owned"
                  class="product-text-link"
                >
                  View in your account<span class="product-text-link-arrow" aria-hidden="true"
                    >&nbsp;&rarr;</span
                  >
                </RouterLink>
                <button
                  v-else-if="column.bundle.stripe_price_id"
                  type="button"
                  class="button product-cta"
                  :disabled="buying === column.bundle.slug"
                  @click="buyNow(column.bundle)"
                >
                  {{ buying === column.bundle.slug ? 'Starting checkout…' : 'Buy bundle' }}
                </button>
                <a v-else class="button product-cta" :href="contactMailto(column.bundle.name)">
                  Request bundle
                </a>
              </div>
            </div>
          </div>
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
  max-width: 72rem;
  margin: 0 auto;
}

#products-title {
  margin-bottom: 1.5rem;
}

/* One cohesive comparison panel (single border, thin dividers between
   columns) rather than three separate floating card-grids - closer to how
   Linear/Vercel's pricing tables read as one object with three regions,
   not an undifferentiated pile of cards. Horizontal scroll is a mobile
   fallback for when the columns don't fit, not the primary interaction -
   same scroll-shadow trick as SubscribeView's .feature-chart-wrap: two
   "cover" gradients (attachment: local, scrolling with the content) sit
   over two "shadow" gradients (attachment: scroll, pinned to the
   viewport), so a shadow only shows on the edge there's actually more to
   scroll to. */
.product-board-wrap {
  margin-top: 2.25rem;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
  /* The border lives on this non-scrolling wrapper, not on .product-board
     itself, so it reads as a fixed frame around the panel - otherwise it
     scrolled away with the content, since .product-board is the element
     that's actually wider than the viewport and moving. */
  border: 1px solid rgba(168, 137, 88, 0.35);
  background-image:
    linear-gradient(to right, var(--color-paper), rgba(243, 239, 230, 0)),
    linear-gradient(to left, var(--color-paper), rgba(243, 239, 230, 0)),
    radial-gradient(farthest-side at 0% 50%, rgba(23, 33, 31, 0.2), rgba(23, 33, 31, 0)),
    radial-gradient(farthest-side at 100% 50%, rgba(23, 33, 31, 0.2), rgba(23, 33, 31, 0));
  background-repeat: no-repeat;
  background-size:
    2.5rem 100%,
    2.5rem 100%,
    1rem 100%,
    1rem 100%;
  background-position:
    left top,
    right top,
    left top,
    right top;
  background-attachment: local, local, scroll, scroll;
}

.product-board {
  display: flex;
  background: var(--color-paper);
}

/* flex-shrink: 0 (plus the matching min-width) keeps each column at a
   comfortable reading width on narrow screens instead of all three
   squeezing evenly into whatever viewport width is available - that's
   what .product-board-wrap's horizontal scroll is for. They still grow
   to share any extra space evenly once there's room for all three. */
.product-column {
  flex: 1 1 19rem;
  flex-shrink: 0;
  min-width: 19rem;
  padding: 2.25rem 1.75rem;
  scroll-snap-align: start;
}

.product-column + .product-column {
  border-left: 1px solid rgba(168, 137, 88, 0.35);
}

.product-column-header {
  margin-bottom: 1.75rem;
  padding-bottom: 1.25rem;
  border-bottom: 1px solid rgba(168, 137, 88, 0.35);
}

.product-column-title {
  margin: 0 0 0.3rem;
  font-size: 1.2rem;
}

.product-column-title::after {
  display: none;
}

.product-column-sublabel {
  margin: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.7rem;
}

/* The bundle isn't a product row - it's the whole column, so it gets one
   CTA at the bottom, after what it bundles, instead of a list entry of
   its own. No description or boxed panel here - that would just restate
   what the items above already say; "Included in bundle" is what makes
   the relationship read correctly without repeating anything. */
.product-column-bundle {
  margin-top: 1.75rem;
}

.product-column-sublist-label {
  margin: 0 0 1rem;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.7rem;
}

.product-column-empty {
  margin: 0;
  color: var(--color-moss);
  font-size: 0.9rem;
}

.product-column-list {
  display: flex;
  flex-direction: column;
}

/* A plain list row (divider between items, no border/shadow/hover-lift of
   its own) - this is one region of a shared comparison panel, not a
   standalone card competing for attention the way a catalog grid would. */
.product-item {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 1.75rem 0;
}

.product-item:first-child {
  padding-top: 0;
}

.product-item:last-child {
  padding-bottom: 0;
}

.product-item + .product-item {
  border-top: 1px solid rgba(168, 137, 88, 0.2);
}

.product-item-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.5rem 0.75rem;
}

.product-name {
  margin: 0;
  font-size: 1.1rem;
}

.product-name::after {
  display: none;
}

/* Quiet moss-bordered tag, matching the eyebrow/column-label convention
   used elsewhere on the site for small uppercase status labels. */
.product-owned-tag {
  flex-shrink: 0;
  padding: 0.2rem 0.55rem;
  border: 1px solid var(--color-moss);
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.68rem;
}

/* Same label, no box around it - just highlighted text, since every
   free item carries this tag and a bordered pill on every row piled on
   top of everything else here. */
.product-open-access-tag {
  flex-shrink: 0;
  margin: 0;
  padding: 0.2rem 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.68rem;
}

.product-description {
  margin: 0;
}

.product-cta {
  display: block;
  width: 100%;
  align-self: stretch;
  margin-top: 0.3rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
  text-align: center;
}

.product-cta:hover,
.product-cta:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
}

/* Plain inline link, not a button at all - for a row that's just "view
   this" or "email us", a bordered button on nearly every row read as
   cluttered next to product-cta's one real "do this now" action. No
   underline (unlike a prose link) - the trailing arrow is the affordance
   instead, same "Read →" convention as HomeView's featured-post-cta and
   grr-section's CTA link. */
.product-text-link {
  align-self: flex-start;
  margin-top: 0.3rem;
  font-weight: 700;
  text-decoration: none;
}

.product-text-link-arrow {
  display: inline-block;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.product-text-link:hover .product-text-link-arrow,
.product-text-link:focus-visible .product-text-link-arrow {
  transform: translateX(4px);
}

.form-error {
  color: var(--color-terracotta);
}

.checkout-notice {
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-moss);
  color: var(--color-moss);
}

button.product-cta {
  cursor: pointer;
}

button.product-cta:disabled {
  cursor: default;
  opacity: 0.6;
}
</style>
