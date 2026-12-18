<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { OPEN_ACCESS_REPORT_PDF, OPEN_ACCESS_REPORT_SLUG } from '../lib/openAccess'
import { TIERS, type Tier } from '../lib/tiers'

// Labels, users and editions come from lib/tiers.ts, shared with
// SubscribeView's comparison table. bundleNote is for anything the
// auto-generated "Also includes" line can't say from product names alone.
// (Items whose content differs by tier, like the country time series, are
// separate products named Pro or Enterprise, so their names already say
// it.) None needed right now.
const BUNDLE_NOTES: Partial<Record<Tier, string>> = {}

const TIER_COLUMNS = TIERS.map((t) => ({ ...t, bundleNote: BUNDLE_NOTES[t.tier] }))

interface Product {
  id: string
  slug: string
  name: string
  description: string | null
  content_url: string | null
  tier: Tier | null
  stripe_price_id: string | null
}

// Items listed here come first in their column, in this order; anything
// else follows alphabetically by name (the products query's own order).
// Without this the Professional and Enterprise columns would list the
// country time series ahead of the report, since "Country..." sorts before
// "Global...". In the Enterprise column the bilateral matrix comes before
// the time series.
const DISPLAY_ORDER = [
  'grr-report',
  'country-time-series',
  'bilateral-remittance-matrix',
  'country-time-series-enterprise',
]

function displayRank(product: Pick<Product, 'slug'>) {
  const index = DISPLAY_ORDER.indexOf(product.slug)
  return index === -1 ? DISPLAY_ORDER.length : index
}

// An item can be bought by card exactly when the product-price Edge
// Function returns a price for it - which it only does for slugs in the
// SELF_SERVE_SLUGS Edge Function secret (shared with
// create-checkout-session). That secret is the one on/off switch; while
// it's unset every professional item falls through to "Request
// individually"/"Request bundle".
function isSelfServe(product: Pick<Product, 'slug'>) {
  return Boolean(prices.value[product.slug])
}

const route = useRoute()
const router = useRouter()
const { user, ready, ensureProfileLoaded, isProfileComplete } = useAuth()
const products = ref<Product[]>([])
// bundle_product_id -> the item products it unlocks (schema.sql's
// bundle_items) - fetched so a bundle's column can say what it includes
// even when an item's own tier puts its full card in a different column
// (enterprise-bundle reuses the tier='professional' Report Pro row, whose
// content is the same in both tiers - see CLAUDE.local.md section 3).
const bundleItemsByBundleId = ref<Map<string, Product[]>>(new Map())
const ownedIds = ref<Set<string>>(new Set())
// Keyed by slug - fetched live from Stripe (product-price Edge Function)
// for self-serve items only, so a price is never hardcoded in this public
// repository (CLAUDE.local.md section 1, rule 3).
// The list price is shown with the payment service fee beside it; the
// total (what Stripe's page then charges) is the fallback when
// product-price can't split the two.
interface LivePrice {
  // What the card is charged, fee included.
  total: string
  // The list price and the fee on top of it, when product-price could
  // split them (null = show the total with "Includes payment service fees").
  list: string | null
  feePercent: number | null
}
const prices = ref<Record<string, LivePrice>>({})
const loading = ref(true)
const error = ref('')
const buying = ref<string | null>(null)
const buyError = ref('')
// route.query.checkout is read once on mount, then stripped from the URL
// (see onMounted) so a refresh or a shared link doesn't keep re-showing
// it. 'cancelled' is Stripe's cancel_url; 'success' is only reachable from
// a checkout started before success_url moved to /checkout/success.
const checkoutNotice = ref<'success' | 'cancelled' | null>(
  route.query.checkout === 'success' || route.query.checkout === 'cancelled'
    ? route.query.checkout
    : null,
)

// ?buy=<slug> is the purchase a visitor started before they had an
// account: "Sign up to buy" sends them through sign-up (or log-in, or the
// complete-profile page) with /publications?buy=<slug> as the return
// address, so once they're back and signed in, checkout starts by itself
// instead of making them find the item and click Buy again. Read once,
// then stripped like ?checkout= so a refresh doesn't start it twice.
const pendingBuySlug = typeof route.query.buy === 'string' ? route.query.buy : null

function buyReturnPath(slug: string) {
  return `/publications?buy=${encodeURIComponent(slug)}`
}

function signupToBuy(slug: string) {
  return { path: '/signup', query: { redirect: buyReturnPath(slug) } }
}

const buyNotice = ref('')

onMounted(async () => {
  if (route.query.checkout || route.query.buy) {
    const rest = { ...route.query }
    delete rest.checkout
    delete rest.buy
    router.replace({ query: rest })
  }

  // Not behind requiresAuth, so the router guard hasn't waited for the
  // session: someone arriving from a magic link or Google sign-in would
  // otherwise look signed out for a moment, lose their ?buy= and see no
  // Owned tags.
  await ready

  const { data, error: queryError } = await supabase
    .from('products')
    .select('id, slug, name, description, content_url, tier, stripe_price_id')
    .order('name')

  if (queryError) {
    error.value = queryError.message
  } else {
    products.value = data ?? []

    const { data: bundleItems } = await supabase
      .from('bundle_items')
      .select('bundle_product_id, item_product_id')
    const byId = new Map(products.value.map((p) => [p.id, p]))
    const grouped = new Map<string, Product[]>()
    for (const row of bundleItems ?? []) {
      const item = byId.get(row.item_product_id)
      if (!item) continue
      const list = grouped.get(row.bundle_product_id) ?? []
      list.push(item)
      grouped.set(row.bundle_product_id, list)
    }
    bundleItemsByBundleId.value = grouped
  }

  if (user.value) {
    const { data: owned } = await supabase
      .from('purchases')
      .select('product_id')
      .eq('user_id', user.value.id)
    ownedIds.value = new Set((owned ?? []).map((row) => row.product_id))
  }

  // Signed in or not: asks about every professional item with a Stripe
  // price (minus anything already owned); the function answers with no
  // price for anything not switched on for self-serve, so only those
  // items' prices ever reach the page.
  const candidates = products.value.filter(
    (p) => p.tier === 'professional' && p.stripe_price_id && !ownedIds.value.has(p.id),
  )
  await Promise.all(
    candidates.map(async (product) => {
      const { data } = await supabase.functions.invoke('product-price', {
        body: { slug: product.slug },
      })
      if (data?.formatted) {
        prices.value = {
          ...prices.value,
          [product.slug]: {
            total: data.formatted,
            list: data.list_formatted ?? null,
            feePercent: data.fee_percent ?? null,
          },
        }
      }
    }),
  )

  loading.value = false

  if (pendingBuySlug && user.value) {
    const product = products.value.find((p) => p.slug === pendingBuySlug)
    if (product && isOwned(product.id)) {
      buyNotice.value = `You already own ${product.name}.`
    } else if (product && isSelfServe(product)) {
      await buyNow(product)
    }
  }
})

const hasSelfServe = computed(() => Object.keys(prices.value).length > 0)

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
// by this function or by the redirect back. Stripe then returns the buyer
// to /checkout/success, which waits for that row (CheckoutSuccessView).
//
// The download is personalized to the buyer's full name, so anyone with an
// incomplete profile is sent to fill it in first and brought back here.
// create-checkout-session refuses them too, as a backstop.
async function buyNow(product: Product) {
  buyError.value = ''
  await ensureProfileLoaded()
  if (!isProfileComplete()) {
    router.push({ path: '/complete-profile', query: { redirect: buyReturnPath(product.slug) } })
    return
  }

  buying.value = product.slug
  const { data, error: invokeError } = await supabase.functions.invoke('create-checkout-session', {
    body: { slug: product.slug },
  })
  if (invokeError || !data?.url) {
    // On a non-2xx response supabase-js leaves `data` empty and puts the
    // function's JSON body on the error's response instead.
    let body: { error?: string; code?: string } | null = null
    if (invokeError instanceof FunctionsHttpError) {
      body = await invokeError.context.json().catch(() => null)
    }
    buying.value = null
    if (body?.code === 'profile_incomplete') {
      router.push({ path: '/complete-profile', query: { redirect: buyReturnPath(product.slug) } })
      return
    }
    buyError.value =
      body?.error ||
      "We couldn't start checkout. Please try again, or email contact@rathaglobal.com."
    return
  }
  window.location.href = data.url
}

// Plain "A, B and C" - no Oxford comma, matching SubscribeView's prose.
function formatList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  if (names.length === 2) return `${names[0]} and ${names[1]}`
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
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
    // The bundle isn't a product row of its own - whatever it includes
    // that's already listed below (same tier) doesn't need repeating; a
    // bundle can also reach into a lower tier's products though
    // (enterprise-bundle reuses the Professional-tier Report Pro row,
    // since its content is the same in both tiers) - those don't have
    // a card anywhere in this column, so they're called out by name
    // instead of silently dropped.
    const bundle = tierProducts.find((p) => p.slug === `${column.tier}-bundle`) ?? null
    // Array.prototype.sort is stable, so equal ranks keep the name order.
    const ownProducts = tierProducts
      .filter((p) => p !== bundle)
      .sort((a, b) => displayRank(a) - displayRank(b))
    const bundleExtras = bundle
      ? (bundleItemsByBundleId.value.get(bundle.id) ?? []).filter(
          (item) => !ownProducts.includes(item),
        )
      : []
    return {
      ...column,
      bundle,
      bundleExtrasText: bundleExtras.length
        ? `Also includes ${formatList(bundleExtras.map((p) => p.name))}.`
        : '',
      products: ownProducts,
    }
  }),
)
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="publications-title">
      <div class="content-container">
        <div class="products-header">
          <div>
            <p class="eyebrow">Publications</p>
            <h1 id="publications-title">Reports &amp; data</h1>
          </div>
          <RouterLink v-if="user" to="/account/owned" class="product-text-link products-header-link">
            Your products<span class="product-text-link-arrow" aria-hidden="true">&nbsp;&rarr;</span>
          </RouterLink>
        </div>
        <p>
          The Open Access report is free to download, no account needed. Professional and
          Enterprise items need a free account.
          <template v-if="hasSelfServe">
            Items with a price below can be bought online by card; others are arranged by email.
          </template>
          <template v-else>They are arranged by email for now.</template>
          For what the report and database cover, see
          <RouterLink to="/subscribe">Global Remittances Report &amp; Database</RouterLink>.
          Professional and Enterprise downloads are personalized to your name and license.
        </p>

        <p v-if="checkoutNotice === 'success'" class="checkout-notice">
          Payment received. It can take a minute to show as owned; your purchase will be in
          <RouterLink to="/account/owned">Your products</RouterLink>.
        </p>
        <p v-else-if="checkoutNotice === 'cancelled'" class="checkout-notice">
          Checkout cancelled. You haven't been charged, and you can buy whenever you're ready.
        </p>
        <p v-if="buyNotice" class="checkout-notice">
          {{ buyNotice }}
          <RouterLink to="/account/owned">Open it in Your products</RouterLink>.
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

              <div class="product-column-body">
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

                    <!-- The Open Access download is the column's own button, at the
                         bottom like the bundle buttons in the other columns. -->
                    <template v-if="product.slug === OPEN_ACCESS_REPORT_SLUG" />
                    <!-- Signed out, but on sale online: show the same live price a
                         signed-in visitor sees, with sign-up as the way to buy. -->
                    <template v-else-if="!user && isSelfServe(product)">
                      <div class="product-buy-row">
                        <RouterLink :to="signupToBuy(product.slug)" class="button product-item-cta">
                          Sign up to buy
                        </RouterLink>
                        <p class="product-price">
                          <template v-if="prices[product.slug]?.list">
                            <span class="product-price-line">
                              {{ prices[product.slug]?.list }}
                              <span class="product-price-fee"
                                >+ {{ prices[product.slug]?.feePercent }}% payment service fee</span
                              >
                            </span>
                          </template>
                          <template v-else>
                            {{ prices[product.slug]?.total }}
                            <span class="product-price-terms">Includes payment service fees</span>
                          </template>
                          <span class="product-price-terms">One-time purchase, 1 named user</span>
                        </p>
                      </div>
                      <p class="product-secure-note">
                        Free account, then secure card payment by Stripe.
                      </p>
                    </template>
                    <RouterLink
                      v-else-if="!user"
                      :to="{ path: '/signup', query: { redirect: '/publications' } }"
                      class="product-text-link"
                    >
                      Sign up for pricing and access<span
                        class="product-text-link-arrow"
                        aria-hidden="true"
                        >&nbsp;&rarr;</span
                      >
                    </RouterLink>
                    <RouterLink
                      v-else-if="product.content_url"
                      :to="`/publications/${product.slug}`"
                      class="button product-item-cta"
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
                    <template v-else-if="isSelfServe(product)">
                      <div class="product-buy-row">
                        <button
                          type="button"
                          class="button product-item-cta"
                          :disabled="buying === product.slug"
                          @click="buyNow(product)"
                        >
                          {{ buying === product.slug ? 'Starting checkout…' : 'Buy now' }}
                        </button>
                        <p class="product-price">
                          <template v-if="prices[product.slug]?.list">
                            <span class="product-price-line">
                              {{ prices[product.slug]?.list }}
                              <span class="product-price-fee"
                                >+ {{ prices[product.slug]?.feePercent }}% payment service fee</span
                              >
                            </span>
                          </template>
                          <template v-else>
                            {{ prices[product.slug]?.total }}
                            <span class="product-price-terms">Includes payment service fees</span>
                          </template>
                          <span class="product-price-terms">One-time purchase, 1 named user</span>
                        </p>
                      </div>
                      <p class="product-secure-note">
                        Secure card payment by Stripe. Download right after paying.
                      </p>
                    </template>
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

                    <div
                      v-if="product.slug === OPEN_ACCESS_REPORT_SLUG && !user"
                      class="product-signup-note"
                    >
                      <p>
                        Sign up if you would like to receive future free reports or newsletters.
                      </p>
                      <RouterLink
                        :to="{ path: '/signup', query: { redirect: '/publications' } }"
                        class="product-text-link"
                      >
                        Sign up<span class="product-text-link-arrow" aria-hidden="true"
                          >&nbsp;&rarr;</span
                        >
                      </RouterLink>
                    </div>
                  </div>
                </div>
              </template>
                <p v-if="column.bundleExtrasText" class="product-column-bundle-extra">
                  {{ column.bundleExtrasText }}
                  <template v-if="column.bundleNote"> {{ column.bundleNote }}</template>
                </p>
              </div>

              <div v-if="column.tier === 'open'" class="product-column-bundle">
                <a
                  :href="OPEN_ACCESS_REPORT_PDF"
                  target="_blank"
                  rel="noopener"
                  class="button product-cta"
                >
                  Download the report
                </a>
              </div>
              <div v-else-if="column.bundle" class="product-column-bundle">
                <RouterLink
                  v-if="!user"
                  :to="{ path: '/signup', query: { redirect: '/publications' } }"
                  class="button product-cta"
                >
                  Sign up to request bundle
                </RouterLink>
                <RouterLink
                  v-else-if="isOwned(column.bundle.id)"
                  to="/account/owned"
                  class="product-text-link"
                >
                  View in your account<span class="product-text-link-arrow" aria-hidden="true"
                    >&nbsp;&rarr;</span
                  >
                </RouterLink>
                <button
                  v-else-if="isSelfServe(column.bundle)"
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

#publications-title {
  margin-bottom: 0;
}

.products-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  margin-bottom: 1.5rem;
}

.products-header-link {
  flex-shrink: 0;
  margin-top: 0.6rem;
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
  display: flex;
  flex-direction: column;
  flex: 1 1 19rem;
  flex-shrink: 0;
  min-width: 19rem;
  padding: 2.25rem 1.75rem;
  scroll-snap-align: start;
}

/* Wraps everything above the bundle CTA and grows to fill the column
   (itself stretched to the tallest column's height, by .product-board's
   default flex align-items) - that's what pins product-column-bundle to
   the same baseline in every column, regardless of how many items a
   given tier lists above it. */
.product-column-body {
  flex: 1;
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
   the relationship read correctly without repeating anything.
   product-column-bundle-extra (whatever a bundle reaches into a lower
   tier for) lives in product-column-body instead, right after the items
   it isn't already one of - it's describing what's in this tier, same as
   the list above it, not part of the "go buy it" action below. The
   divider here reads as a footer bar, same convention as
   product-column-header's rule below the title - and matters more now
   that product-column-body's flex-grow can put real distance between the
   list and this block. */
.product-column-bundle {
  margin-top: 1.75rem;
  padding-top: 1.75rem;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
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

.product-column-bundle-extra {
  margin: 1.75rem 0 0.75rem;
  color: var(--color-moss);
  font-size: 0.85rem;
  line-height: 1.5;
}

/* Sits under the Open Access report's download link for signed-out
   visitors - a quieter, separate aside rather than a second CTA. */
.product-signup-note {
  display: flex;
  flex-direction: column;
  margin-top: 1.25rem;
  padding-top: 1.25rem;
  border-top: 1px solid rgba(168, 137, 88, 0.2);
  color: var(--color-moss);
  font-size: 0.85rem;
  line-height: 1.5;
}

.product-signup-note p {
  margin: 0;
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

/* Fetched live from Stripe (product-price Edge Function), never
   hardcoded here - see the ref's comment in the script block. */
/* Buy now with its list price beside it; wraps under the button in a
   narrow column. */
.product-buy-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
  margin-top: 0.3rem;
}

.product-buy-row .product-item-cta {
  margin-top: 0;
}

.product-price {
  display: flex;
  flex-direction: column;
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
  line-height: 1.2;
}

.product-price-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.4rem;
}

/* The fee sits on the price line but reads as an add-on, not part of the
   price: smaller, lighter and in brass rather than ink. */
.product-price-fee {
  color: var(--color-brass);
  font-size: 0.8rem;
  font-weight: 400;
  letter-spacing: 0.01em;
}

.product-price-terms,
.product-secure-note {
  color: var(--color-moss);
  font-size: 0.85rem;
  font-weight: 400;
}

.product-secure-note {
  margin: 0;
}

/* Bundle actions only (Buy bundle / Request bundle) - the one loud,
   full-width CTA per column, so it reads as the column's headline action
   next to product-item-cta's quieter buttons below. */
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

/* Per-item actions (Buy now / Preview & download) - plain .button
   (paper/indigo, brass border, content-width) rather than product-cta's
   solid terracotta fill, so an item's own purchase reads as a smaller,
   quieter choice than buying the whole column's bundle. */
.product-item-cta {
  align-self: flex-start;
  margin-top: 0.3rem;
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

button.product-cta:disabled,
button.product-item-cta:disabled {
  cursor: default;
  opacity: 0.6;
}
</style>
