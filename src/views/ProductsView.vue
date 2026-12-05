<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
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
}

const TIER_COLUMNS: { tier: Tier; label: string; sublabel: string }[] = [
  { tier: 'open', label: 'Open Access', sublabel: 'Free for everyone' },
  { tier: 'professional', label: 'Professional', sublabel: '1 named user' },
  { tier: 'enterprise', label: 'Enterprise', sublabel: 'Up to 10 users' },
]

const { user } = useAuth()
const products = ref<Product[]>([])
const ownedIds = ref<Set<string>>(new Set())
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  const { data, error: queryError } = await supabase
    .from('products')
    .select('id, slug, name, description, content_url, tier')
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

const loggedIn = computed(() => Boolean(user.value))

// Ungrouped/unrecognized tiers fall back to 'professional' rather than
// disappearing, so a product never silently drops off the page just for
// missing a tier value.
const columns = computed(() =>
  TIER_COLUMNS.map((column) => ({
    ...column,
    products: products.value.filter((p) =>
      column.tier === 'professional'
        ? p.tier === 'professional' || !p.tier
        : p.tier === column.tier,
    ),
  })),
)
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="products-title">
      <div class="content-container">
        <p class="eyebrow">Products</p>
        <h1 id="products-title">Reports &amp; data</h1>
        <p>
          The Open Access report and data below are free for everyone and don't require an account.
          See the
          <RouterLink to="/subscribe">Global Remittances Report &amp; Database</RouterLink>
          page for full bundle details, or request any other item via email.
        </p>

        <p v-if="loading">Loading…</p>
        <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="products.length === 0">No products are available right now.</p>
        <div v-else class="product-board">
          <div v-for="column in columns" :key="column.tier" class="product-column">
            <div class="product-column-header">
              <h2 class="product-column-title">{{ column.label }}</h2>
              <p class="product-column-sublabel">{{ column.sublabel }}</p>
            </div>

            <p v-if="column.products.length === 0" class="product-column-empty">
              Nothing listed here yet.
            </p>
            <div v-else class="product-column-cards">
              <div v-for="product in column.products" :key="product.id" class="product-card">
                <div class="product-card-header">
                  <h3 class="product-name">{{ product.name }}</h3>
                  <p v-if="product.content_url" class="product-open-access-tag">Open access</p>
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
                  class="button product-secondary-cta"
                >
                  View in your account
                </RouterLink>
                <a v-else class="button product-cta" :href="contactMailto(product.name)"
                  >Request via email</a
                >
              </div>
            </div>
          </div>
        </div>

        <p v-if="!loading && !loggedIn" class="products-note">
          <RouterLink to="/login">Log in</RouterLink> or
          <RouterLink to="/signup">create an account</RouterLink>
          to track items you've been granted access to.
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
  max-width: 72rem;
  margin: 0 auto;
}

#products-title {
  margin-bottom: 1.5rem;
}

/* A horizontally-scrolling board of tier columns rather than one flat
   grid - open/professional/enterprise read as three distinct lists
   instead of an undifferentiated pile of cards. Same scroll-shadow trick
   as SubscribeView's .feature-chart-wrap: two "cover" gradients
   (attachment: local, scrolling with the content) sit over two "shadow"
   gradients (attachment: scroll, pinned to the viewport), so a shadow
   only shows on the edge there's actually more to scroll to. */
.product-board {
  display: flex;
  gap: 1.5rem;
  margin-top: 1.5rem;
  overflow-x: auto;
  padding-bottom: 0.5rem;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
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

.product-column {
  display: flex;
  flex: 1 1 16rem;
  flex-direction: column;
  min-width: 16rem;
  scroll-snap-align: start;
}

.product-column-header {
  margin-bottom: 1rem;
  padding-bottom: 0.6rem;
  border-bottom: 1px solid rgba(168, 137, 88, 0.35);
}

.product-column-title {
  margin: 0 0 0.2rem;
  font-size: 1.1rem;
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

.product-column-empty {
  margin: 0;
  color: var(--color-moss);
  font-size: 0.9rem;
}

/* Each column scrolls on its own once it has enough cards, instead of
   stretching the whole board to fit the tallest column. */
.product-column-cards {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-height: 36rem;
  overflow-y: auto;
  padding-right: 0.25rem;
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
.product-owned-tag,
.product-open-access-tag {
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

.product-cta {
  align-self: flex-start;
  margin-top: 0.75rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
}

.product-cta:hover,
.product-cta:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
}

/* Deliberately left on the plain `.button` look (paper/indigo, brass
   border) rather than the terracotta fill above - used for a link back to
   content already owned, which shouldn't compete with .product-cta's
   "do this now" for attention. */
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
</style>
