<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { OPEN_ACCESS_REPORT_PDF, OPEN_ACCESS_REPORT_SLUG } from '../lib/openAccess'
import { CURRENT_EDITION_ID, TIERS, isCurrentEditionOnly, type Tier } from '../lib/tiers'
import { fetchLivePrice, type LivePrice } from '../lib/livePrices'
import { useCart } from '../composables/useCart'
import EditionTabs from '../components/edition-tabs.vue'
import { splitName } from '../lib/productName'
import CartToggle from '../components/cart-toggle.vue'
import ProductInfo from '../components/product-info.vue'
import { PRODUCT_INFO } from '../content/productInfo'

// Who the report and database are for, in the header's side column.
const AUDIENCE = [
  { who: 'Remittance companies and fintechs', why: 'sizing markets and choosing corridors' },
  {
    who: 'Governments, central banks and debt managers',
    why: 'monitoring the balance of payments',
  },
  { who: 'Investors, banks and rating agencies', why: 'assessing sovereign risk' },
  {
    who: 'International organizations',
    why: 'working on surveillance and development finance',
  },
  { who: 'Researchers, foundations and diaspora organizations', why: '' },
]

// Labels, users and editions come from lib/tiers.ts. bundleNote is an optional line after
// "Bundles everything above." None needed right now.
const BUNDLE_NOTES: Partial<Record<Tier, string>> = {}

// Short lines that replace an item's full description in a tier where
// what matters is how it differs from the tier below. Enterprise lists
// everything its bundle includes, the Professional-tier Report Pro too.
const TIER_ITEM_NOTES: Partial<Record<Tier, Record<string, string>>> = {
  open: {
    'open-access-report':
      'The Open Access edition of the Global Remittances Report provides, twice a year in June and December, an independent and authoritative account of remittance flows worldwide. Each edition updates the latest estimates for 218 economies, reviews the developments that have shaped flows since the previous edition, and presents an estimate for the current year. The first edition, in December 2026, titled "Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and Rising," covers flows through 2025, estimates for 2026, and forecasts for 2027.',
  },
  enterprise: {
    'grr-report': 'The full report, for every named user.',
    'bilateral-remittance-matrix':
      'Estimated 2026 remittance flows in 9,369 sender-to-recipient corridors among 218 economies: the bilateral detail behind the country totals.',
    'country-time-series-enterprise': 'Including additional 2027 forecast',
  },
}

// Items given more room in a tier's row (bigger name, longer note), and
// the one item only that tier has, which also gets its own panel and tag.
const TIER_FEATURED: Partial<Record<Tier, string[]>> = {
  enterprise: ['bilateral-remittance-matrix', 'grr-report'],
}
// Per-tier order, ahead of DISPLAY_ORDER: Enterprise puts its matrix
// first (the left column), then the time series and Report Pro stacked
// beside it.
const TIER_ORDER: Partial<Record<Tier, string[]>> = {
  enterprise: [
    'bilateral-remittance-matrix',
    'country-time-series-enterprise',
    'country-time-series',
    'grr-report',
  ],
}
const TIER_EXCLUSIVE: Partial<Record<Tier, string>> = {
  enterprise: 'bilateral-remittance-matrix',
}

// One image per tier, beside its row: the Open Access report's cover, the
// headline chart for Professional, and the 218-economy map for Enterprise
// (the matrix and corridors). All from the published Open Access report.
const TIER_IMAGES: Record<Tier, { src: string; alt: string }> = {
  open: {
    src: '/images/publications/open-access-cover.jpg',
    alt: 'Cover of the Global Remittances Report No. 1, December 2026',
  },
  professional: {
    src: '/images/publications/professional-chart-page.jpg',
    alt: 'Report page: remittances to low- and middle-income countries compared with foreign direct investment and official development assistance, 2000-2025',
  },
  enterprise: {
    src: '/images/publications/enterprise-chart-page.jpg',
    alt: 'Report page: the 20 largest remittance recipients in 2026, led by India',
  },
}

// How many loading boxes each tier shows until its items arrive: roughly
// what it lists, so the page doesn't jump much when they come in.
const SKELETON_ITEMS: Record<Tier, number> = {
  open: 1,
  professional: 2,
  enterprise: TIER_ORDER.enterprise?.length ?? 3,
}

const TIER_COLUMNS = TIERS.map((t) => ({
  ...t,
  bundleNote: BUNDLE_NOTES[t.tier],
  image: TIER_IMAGES[t.tier],
}))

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

function featuredRank(tier: Tier, product: Pick<Product, 'slug'>) {
  const order = TIER_ORDER[tier] ?? []
  const index = order.indexOf(product.slug)
  return index === -1 ? order.length : index
}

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

// Sold online in its column as things stand: priced in Stripe, and the
// column's edition choice is just the current edition (June 2027 or both
// are requested from the cart, with the discount applied in the quote).
function sellsOnline(product: Pick<Product, 'slug' | 'tier'>) {
  return isSelfServe(product) && isCurrentEditionOnly(editionChoice.value[columnTier(product)])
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
// Keyed by slug - fetched live from Stripe for self-serve items only (see
// lib/livePrices.ts).
const prices = ref<Record<string, LivePrice>>({})

// Everything that isn't bought on the spot goes in the cart: CartView
// splits it into Buy now (sold online) and Request access (everything
// else, sent to us by email).
const cart = useCart()

// Which edition(s) each tier's column is showing, from its edition tabs
// (only tiers with chooseEditions have tabs).
// What's added to the cart from that column carries this choice.
const editionChoice = ref<Record<Tier, string[]>>({
  open: [CURRENT_EDITION_ID],
  professional: [CURRENT_EDITION_ID],
  enterprise: [CURRENT_EDITION_ID],
})

function columnTier(product: Pick<Product, 'tier'>): Tier {
  return product.tier ?? 'professional'
}

function addToCart(product: Product) {
  cart.add(product.slug, editionChoice.value[columnTier(product)])
}

function toggleCart(product: Product) {
  if (cart.has(product.slug)) cart.remove(product.slug)
  else addToCart(product)
}
// loading: the product list (the board shows its tiers at once, with
// loading boxes for the items). pricesLoading: the live Stripe prices,
// which come after and only fill in the price rows.
const loading = ref(true)
const pricesLoading = ref(true)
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

// ?buy=<slug> is a Buy now that had to detour first: a signed-in buyer
// with an incomplete profile goes through the complete-profile page with
// /publications?buy=<slug> as the return address, so checkout starts by
// itself once they're back. (Signed-out visitors buy through the cart,
// whose checkout handles sign-up.) Read once,
// then stripped like ?checkout= so a refresh doesn't start it twice.
const pendingBuySlug = typeof route.query.buy === 'string' ? route.query.buy : null

// ?add=<slug> puts an item in the cart on arrival, for links from
// elsewhere on the site (the home banner's Buy button). Nothing happens if
// it's already in the cart, isn't listed here, or the visitor already owns
// it (they get a note instead). Read once and stripped like ?buy=.
const pendingAddSlug = typeof route.query.add === 'string' ? route.query.add : null

function buyReturnPath(slug: string) {
  return `/publications?buy=${encodeURIComponent(slug)}`
}

const buyNotice = ref('')

onMounted(async () => {
  if (route.query.checkout || route.query.buy || route.query.add) {
    const rest = { ...route.query }
    delete rest.checkout
    delete rest.buy
    delete rest.add
    // Keeps the hash (#professional etc.), which the tier scroll below
    // still needs once the products have loaded.
    router.replace({ query: rest, hash: route.hash })
  }

  // Not behind requiresAuth, so the router guard hasn't waited for the
  // session: someone arriving from a magic link or Google sign-in would
  // otherwise look signed out for a moment, lose their ?buy= and see no
  // Owned tags.
  await ready

  // The list, what's in each bundle, and what this visitor owns, all at
  // once.
  const [productsResult, bundleResult, ownedResult] = await Promise.all([
    supabase
      .from('products')
      .select('id, slug, name, description, content_url, tier, stripe_price_id')
      // Unlisted products (private custom bundles, see schema.sql) stay off
      // the public board; their bundle_items rows then find no product here
      // and drop out below.
      .eq('listed', true)
      .order('name'),
    supabase.from('bundle_items').select('bundle_product_id, item_product_id'),
    user.value
      ? supabase.from('purchases').select('product_id').eq('user_id', user.value.id)
      : Promise.resolve({ data: [] as { product_id: string }[] }),
  ])

  if (productsResult.error) {
    error.value = productsResult.error.message
  } else {
    products.value = productsResult.data ?? []
    const byId = new Map(products.value.map((p) => [p.id, p]))
    const grouped = new Map<string, Product[]>()
    for (const row of bundleResult.data ?? []) {
      const item = byId.get(row.item_product_id)
      if (!item) continue
      const list = grouped.get(row.bundle_product_id) ?? []
      list.push(item)
      grouped.set(row.bundle_product_id, list)
    }
    bundleItemsByBundleId.value = grouped
  }
  ownedIds.value = new Set((ownedResult.data ?? []).map((row) => row.product_id))

  if (pendingAddSlug) {
    const product = products.value.find((p) => p.slug === pendingAddSlug)
    if (product && isOwned(product.id)) {
      buyNotice.value = `You already own ${product.name}.`
    } else if (product && !cart.has(product.slug)) {
      addToCart(product)
    }
  }

  // The board can show now; prices fill in their rows as they arrive.
  loading.value = false

  // Signed in or not: asks about every professional item with a Stripe
  // price (minus anything already owned); the function answers with no
  // price for anything not switched on for self-serve, so only those
  // items' prices ever reach the page.
  await Promise.all(
    products.value.filter(awaitsPrice).map(async (product) => {
      const price = await fetchLivePrice(product.slug)
      if (price) prices.value = { ...prices.value, [product.slug]: price }
    }),
  )
  pricesLoading.value = false

  if (pendingBuySlug && user.value) {
    const product = products.value.find((p) => p.slug === pendingBuySlug)
    if (product && isOwned(product.id)) {
      buyNotice.value = `You already own ${product.name}.`
    } else if (product && isSelfServe(product)) {
      await buyNow(product)
    }
  }
})

// Could have a live price on the way: professional, priced in Stripe, not
// already owned.
function awaitsPrice(product: Product) {
  return product.tier === 'professional' && !!product.stripe_price_id && !isOwned(product.id)
}

// Its price row shows a loading box until the prices are in.
function priceLoading(product: Product) {
  return pricesLoading.value && awaitsPrice(product)
}

const hasSelfServe = computed(() => Object.keys(prices.value).length > 0)

function isOwned(productId: string) {
  return ownedIds.value.has(productId)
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

// Ungrouped/unrecognized tiers fall back to 'professional' rather than
// disappearing, so a product never silently drops off the page just for
// missing a tier value.
// Each tier's report page hangs beside its text, below the tier's
// heading, at one size for every tier (CSS --page-width). The heading's
// height varies (edition tabs can wrap), so measure it and pass it on as
// --header-space for the page's top. Below 761px the page is a small
// thumbnail beside the heading instead (CSS), and this isn't used.
const pageObserver =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver((entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement
          const header = el.querySelector<HTMLElement>('.product-column-header')
          const headerSpace = header
            ? header.offsetHeight + parseFloat(getComputedStyle(header).marginBottom)
            : 0
          el.style.setProperty('--header-space', `${headerSpace}px`)
        }
        scheduleEqualize()
      })

// With the page beside the text (761px up), the shorter tiers match each
// other's height; the tallest (Enterprise, with the most items) keeps its
// own rather than leaving the others mostly empty.
let equalizeFrame = 0
function scheduleEqualize() {
  if (!equalizeFrame) equalizeFrame = requestAnimationFrame(equalizeCards)
}
function equalizeCards() {
  equalizeFrame = 0
  const cards = [...tierEls.values()]
  cards.forEach((el) => (el.style.minHeight = ''))
  if (cards.length < 3 || !window.matchMedia('(min-width: 761px)').matches) return
  const heights = cards.map((el) => el.offsetHeight)
  const tallest = heights.indexOf(Math.max(...heights))
  const others = cards.filter((_, i) => i !== tallest)
  const height = Math.max(...heights.filter((_, i) => i !== tallest))
  others.forEach((el) => (el.style.minHeight = `${height}px`))
}

function observeColumn(el: unknown) {
  if (el instanceof HTMLElement) pageObserver?.observe(el)
}

onBeforeUnmount(() => pageObserver?.disconnect())

// The tiers are ordinary sections, one after another, as tall as their
// content; the page scrolls through them freely. Two
// touches of motion: each tier's report page drifts a little slower than
// its text (parallax, from the scroll position), and each tier fades up
// once as it first comes into view (a trigger, not tied to the scroll).
// The tier links above say which tier is in view and jump to one.
const tierEls = new Map<Tier, HTMLElement>()
const revealed = ref(new Set<Tier>())
const openTierId = ref<Tier>(TIER_COLUMNS[0]!.tier)
const reduceMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const revealObserver =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue
            const tier = (entry.target as HTMLElement).dataset.tier as Tier
            revealed.value = new Set([...revealed.value, tier])
            revealObserver?.unobserve(entry.target)
          }
        },
        { threshold: 0.12 },
      )

function registerInner(tier: Tier, el: unknown) {
  if (el instanceof HTMLElement) {
    tierEls.set(tier, el)
    observeColumn(el)
    if (reduceMotion || !revealObserver) revealed.value = new Set([...revealed.value, tier])
    else revealObserver.observe(el)
  } else {
    tierEls.delete(tier)
  }
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n))
}

let scrollFrame = 0
function updateTiers() {
  scrollFrame = 0
  const vh = window.innerHeight
  let inView: Tier | null = null
  for (const [tier, el] of tierEls) {
    const r = el.getBoundingClientRect()
    if (r.top <= vh * 0.4 && r.bottom > vh * 0.4) inView = tier
    if (reduceMotion) continue
    // Below the middle of the window the page sits a little low and
    // catches up as the tier scrolls to the middle, then drifts on ahead.
    const offset = r.top + r.height / 2 - vh / 2
    el.style.setProperty('--parallax', `${clamp(offset * 0.04, -12, 12).toFixed(1)}px`)
  }
  if (inView && inView !== openTierId.value) openTierId.value = inView
}

function scheduleTiers() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(updateTiers)
}

// "Open Access" -> "open-access": each tier section's id, so
// /publications#enterprise links straight to it.
function tierAnchor(tier: Tier) {
  const label = TIER_COLUMNS.find((c) => c.tier === tier)?.label ?? tier
  return label.toLowerCase().replace(/\s+/g, '-')
}

function goToTier(tier: Tier, instant = false) {
  const el = tierEls.get(tier)?.parentElement
  if (!el) return
  window.history.replaceState(window.history.state, '', `#${tierAnchor(tier)}`)
  const y = el.getBoundingClientRect().top + window.scrollY
  window.scrollTo({ top: y, behavior: reduceMotion || instant ? 'instant' : 'smooth' })
}

onMounted(() => {
  window.addEventListener('scroll', scheduleTiers, { passive: true })
  window.addEventListener('resize', scheduleTiers)
})

// The sections only exist once the products have loaded, after the
// router's own scroll-to-hash has given up, so a link to a tier lands here.
watch(loading, async (isLoading) => {
  if (isLoading) return
  await nextTick()
  updateTiers()
  const tier = TIER_COLUMNS.find((c) => `#${tierAnchor(c.tier)}` === route.hash)?.tier
  if (tier) goToTier(tier, true)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(scrollFrame)
  cancelAnimationFrame(equalizeFrame)
  revealObserver?.disconnect()
  window.removeEventListener('scroll', scheduleTiers)
  window.removeEventListener('resize', scheduleTiers)
})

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
    // Items the bundle takes from a lower tier (Enterprise's Report Pro)
    // are listed here too, as part of the bundle rather than for sale on
    // their own in this tier.
    const bundleExtras = bundle
      ? (bundleItemsByBundleId.value.get(bundle.id) ?? []).filter(
          (item) => !ownProducts.includes(item),
        )
      : []
    return {
      ...column,
      bundle,
      includedOnly: new Set(bundleExtras.map((p) => p.id)),
      itemNotes: TIER_ITEM_NOTES[column.tier] ?? {},
      featured: new Set(TIER_FEATURED[column.tier] ?? []),
      exclusive: TIER_EXCLUSIVE[column.tier] ?? null,
      // TIER_ORDER first (Enterprise: the matrix, then whichever time
      // series the bundle carries, then Report Pro).
      products: [...bundleExtras, ...ownProducts].sort(
        (a, b) =>
          featuredRank(column.tier, a) - featuredRank(column.tier, b) ||
          displayRank(a) - displayRank(b),
      ),
    }
  }),
)
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="publications-title">
      <div class="content-container">
        <div class="publications-band publications-head">
          <div class="products-header">
            <div>
              <p class="publications-eyebrow">
                <span class="publications-eyebrow-section">
                  Publications
                  <span class="eyebrow-divider">&middot;</span>
                </span>
                <span class="publications-eyebrow-accent">First edition, December 2026</span>
              </p>
              <h1 id="publications-title">Global Remittances Report &amp; Database</h1>
            </div>
            <RouterLink
              v-if="user"
              to="/account/owned"
              class="product-text-link products-header-link"
            >
              Your Products<span class="product-text-link-arrow" aria-hidden="true"
                >&nbsp;&rarr;</span
              >
            </RouterLink>
          </div>
          <div class="publications-head-grid">
            <div class="publications-main">
              <div class="publications-intro">
                <p class="publications-lede">
                  The Global Remittances Report (GRR) provides, twice a year in June and December,
                  an independent and authoritative account of remittance flows worldwide. Each
                  edition updates the latest estimates for 218 economies, reviews the developments
                  that have shaped flows since the previous edition, and presents an estimate for
                  the current year and a forecast for the next. The first edition, in December 2026,
                  covers flows through 2025, estimates for 2026 and a forecast for 2027.
                </p>
                <p>
                  Remittances to low- and middle-income countries are now larger than foreign direct
                  investment and official development assistance combined, and for many countries
                  they are the largest source of foreign exchange. The forces acting on them are
                  shifting quickly: new taxes on remittances, tighter migration policies and
                  deportations, cuts in official aid, trade tensions, conflicts, and the rapid
                  spread of digital channels, including stablecoins. Policymakers and markets need a
                  current, independent reading of what these developments mean for remittance flows.
                  The GRR provides it, tracking outward as well as inward flows, in high-income as
                  well as low- and middle-income countries.
                </p>
              </div>
              <!-- Quick links to each tier, under the intro: each one
                   scrolls to that tier (#open-access, #professional,
                   #enterprise also work as links from elsewhere). -->
              <nav
                v-if="!error && (loading || products.length > 0)"
                class="tier-tabs"
                aria-label="Product tiers"
              >
                <a
                  v-for="column in columns"
                  :key="column.tier"
                  :href="`#${tierAnchor(column.tier)}`"
                  class="tier-tab"
                  :class="{ 'tier-tab-active': openTierId === column.tier }"
                  :aria-current="openTierId === column.tier ? 'true' : undefined"
                  @click.prevent="goToTier(column.tier)"
                  >{{ column.label }}</a
                >
              </nav>
            </div>

            <aside class="publications-audience" aria-labelledby="audience-title">
              <h2 id="audience-title" class="publications-aside-label">Audience</h2>
              <p class="publications-audience-intro">
                For readers who need reliable numbers on remittances for decisions, analysis and
                policy:
              </p>
              <ul class="publications-audience-list">
                <li v-for="item in AUDIENCE" :key="item.who">
                  <strong>{{ item.who }}</strong
                  ><template v-if="item.why">, {{ item.why }}</template>
                </li>
              </ul>
              <p class="publications-how-to-buy">
                The Open Access report is free to download, no account needed.
                <template v-if="hasSelfServe">
                  Items with a price below can be bought online by card, with a free account.
                </template>
                Add anything else to your cart to request access, and we'll reply by email.
                Professional and Enterprise downloads are personalized to your name and license.
              </p>
            </aside>
          </div>
        </div>

        <p v-if="checkoutNotice === 'success'" class="checkout-notice">
          Payment received. It can take a minute to show as owned; your purchase will be in
          <RouterLink to="/account/owned">Your Products</RouterLink>.
        </p>
        <p v-else-if="checkoutNotice === 'cancelled'" class="checkout-notice">
          Checkout cancelled. You haven't been charged, and you can buy whenever you're ready.
        </p>
        <p v-if="buyNotice" class="checkout-notice">
          {{ buyNotice }}
          <RouterLink to="/account/owned">Open it in Your Products</RouterLink>.
        </p>
        <p v-if="buyError" class="form-error" role="alert">{{ buyError }}</p>

        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="!loading && products.length === 0">No products are available right now.</p>
        <!-- A scroll track: the board pins while the page scrolls through
             it, and the scroll position decides which tier is open (see
             updateDeck). -->
        <template v-else>
          <div class="product-board-track">
            <div class="product-board-wrap">
              <div class="product-board">
                <div
                  v-for="column in columns"
                  :key="column.tier"
                  :id="tierAnchor(column.tier)"
                  class="product-column"
                  :class="`product-column-${column.tier}`"
                >
                  <div class="product-column-panel">
                    <div
                      :ref="(el) => registerInner(column.tier, el)"
                      class="product-column-inner"
                      :class="{ 'product-column-revealed': revealed.has(column.tier) }"
                      :data-tier="column.tier"
                    >
                      <figure class="product-column-image">
                        <img
                          v-lightbox="column.image.alt"
                          :src="column.image.src"
                          :alt="column.image.alt"
                          loading="lazy"
                        />
                      </figure>
                      <div class="product-column-header">
                        <div class="product-column-heading">
                          <h2 class="product-column-title">{{ column.label }}</h2>
                          <p class="product-column-sublabel">
                            {{ column.chooseEditions ? column.users : column.sublabel }}
                          </p>
                        </div>
                        <EditionTabs
                          v-if="column.chooseEditions"
                          v-model="editionChoice[column.tier]"
                          :editions="column.editions"
                          :label="`${column.label} editions`"
                          :discount-percent="column.bothEditionsDiscountPercent"
                          compact
                          class="product-column-editions"
                        />
                      </div>

                      <div class="product-column-body" :aria-busy="loading ? 'true' : undefined">
                        <!-- Until the items arrive: boxes where they'll be. -->
                        <div
                          v-if="loading"
                          class="product-column-list"
                          :class="{ 'product-column-list-featured': column.featured.size > 0 }"
                          aria-hidden="true"
                        >
                          <div
                            v-for="n in SKELETON_ITEMS[column.tier]"
                            :key="n"
                            class="product-item product-item-skeleton"
                            :class="{
                              'product-item-featured': column.featured.size > 0 && n <= 2,
                              'product-item-exclusive': !!column.exclusive && n === 1,
                            }"
                          >
                            <span class="skeleton skeleton-name" />
                            <span class="skeleton skeleton-line" />
                            <span class="skeleton skeleton-line" />
                            <span class="skeleton skeleton-line skeleton-line-short" />
                            <span v-if="column.tier !== 'open'" class="skeleton skeleton-price" />
                          </div>
                        </div>
                        <p
                          v-else-if="!column.bundle && column.products.length === 0"
                          class="product-column-empty"
                        >
                          Nothing listed here yet.
                        </p>
                        <template v-else-if="column.products.length > 0">
                          <div
                            class="product-column-list"
                            :class="{ 'product-column-list-featured': column.featured.size > 0 }"
                          >
                            <div
                              v-for="product in column.products"
                              :key="product.id"
                              class="product-item"
                              :class="{
                                'product-item-featured': column.featured.has(product.slug),
                                'product-item-exclusive': column.exclusive === product.slug,
                              }"
                            >
                              <p
                                v-if="column.exclusive === product.slug"
                                class="product-eyebrow product-eyebrow-exclusive"
                              >
                                Enterprise only
                              </p>
                              <p
                                v-else-if="column.includedOnly.has(product.id)"
                                class="product-eyebrow"
                              >
                                In the bundle
                              </p>
                              <div class="product-item-header">
                                <h3 class="product-name">
                                  {{ splitName(product.name).main }}
                                  <span
                                    v-if="splitName(product.name).tierWord"
                                    class="product-name-tier"
                                    >{{ splitName(product.name).tierWord }}</span
                                  >
                                  <span
                                    v-if="splitName(product.name).detail"
                                    class="product-name-detail"
                                    >{{ splitName(product.name).detail }}</span
                                  >
                                </h3>
                                <p v-if="product.tier === 'open'" class="product-open-access-tag">
                                  Open access
                                </p>
                                <p v-else-if="isOwned(product.id)" class="product-owned-tag">
                                  Owned
                                </p>
                              </div>
                              <p
                                v-if="column.itemNotes[product.slug] ?? product.description"
                                class="product-description"
                              >
                                {{ column.itemNotes[product.slug] ?? product.description }}
                              </p>
                              <ProductInfo
                                v-if="PRODUCT_INFO[product.slug]"
                                :info="PRODUCT_INFO[product.slug]!"
                                :name="product.name"
                              />

                              <!-- The Open Access download is the column's own button, at the
                         bottom like the bundle buttons in the other columns. -->
                              <!-- Part of this tier's bundle only (not sold on its own here). -->
                              <template
                                v-if="
                                  column.includedOnly.has(product.id) ||
                                  product.slug === OPEN_ACCESS_REPORT_SLUG
                                "
                              />
                              <RouterLink
                                v-else-if="user && product.content_url"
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
                                View in your account<span
                                  class="product-text-link-arrow"
                                  aria-hidden="true"
                                  >&nbsp;&rarr;</span
                                >
                              </RouterLink>
                              <!-- On sale online: the live price, Buy now (or sign up to buy,
                         signed out), and the cart as the other way to buy it. -->
                              <!-- Its live price is still on the way. -->
                              <div v-else-if="priceLoading(product)" class="product-buy">
                                <p class="product-price" aria-label="Loading price">
                                  <span class="skeleton skeleton-price-figure" />
                                  <span class="skeleton skeleton-price-fee" />
                                </p>
                                <div class="product-actions">
                                  <CartToggle
                                    :in-cart="cart.has(product.slug)"
                                    :name="product.name"
                                    @toggle="toggleCart(product)"
                                  />
                                </div>
                              </div>
                              <template v-else-if="sellsOnline(product)">
                                <div class="product-buy">
                                  <p class="product-price">
                                    <template v-if="prices[product.slug]?.list">
                                      {{ prices[product.slug]?.list }}
                                      <span class="product-price-fee"
                                        >+ {{ prices[product.slug]?.feePercent }}% payment service
                                        fee</span
                                      >
                                    </template>
                                    <template v-else>
                                      {{ prices[product.slug]?.total }}
                                      <span class="product-price-fee"
                                        >incl. payment service fees</span
                                      >
                                    </template>
                                  </p>
                                  <div class="product-actions">
                                    <button
                                      v-if="user"
                                      type="button"
                                      class="button product-item-cta product-buy-now"
                                      :disabled="buying === product.slug"
                                      @click="buyNow(product)"
                                    >
                                      {{
                                        buying === product.slug ? 'Starting checkout…' : 'Buy now'
                                      }}
                                    </button>
                                    <CartToggle
                                      :in-cart="cart.has(product.slug)"
                                      :name="product.name"
                                      @toggle="toggleCart(product)"
                                    />
                                  </div>
                                </div>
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
                              <!-- Not sold online: requested from the cart. -->
                              <div v-else class="product-buy">
                                <p class="product-price product-price-request">
                                  Price on request
                                  <span class="product-price-fee">quoted via email</span>
                                </p>
                                <div class="product-actions">
                                  <CartToggle
                                    :in-cart="cart.has(product.slug)"
                                    :name="product.name"
                                    @toggle="toggleCart(product)"
                                  />
                                </div>
                              </div>

                              <div
                                v-if="product.slug === OPEN_ACCESS_REPORT_SLUG && !user"
                                class="product-signup-note"
                              >
                                <p>
                                  Sign up if you would like to receive future free reports or
                                  newsletters.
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
                      <div v-else-if="loading" class="product-column-bundle" aria-hidden="true">
                        <span class="skeleton skeleton-button" />
                      </div>
                      <div v-else-if="column.bundle" class="product-column-bundle">
                        <RouterLink
                          v-if="isOwned(column.bundle.id)"
                          to="/account/owned"
                          class="product-text-link"
                        >
                          View in your account<span
                            class="product-text-link-arrow"
                            aria-hidden="true"
                            >&nbsp;&rarr;</span
                          >
                        </RouterLink>
                        <span
                          v-else-if="user && priceLoading(column.bundle)"
                          class="skeleton skeleton-button"
                          aria-hidden="true"
                        />
                        <button
                          v-else-if="user && sellsOnline(column.bundle)"
                          type="button"
                          class="button product-cta"
                          :disabled="buying === column.bundle.slug"
                          @click="buyNow(column.bundle)"
                        >
                          {{ buying === column.bundle.slug ? 'Starting checkout…' : 'Buy bundle' }}
                        </button>
                        <RouterLink
                          v-else-if="cart.has(column.bundle.slug)"
                          to="/cart"
                          class="button product-cta"
                        >
                          In cart · view cart
                        </RouterLink>
                        <button
                          v-else
                          type="button"
                          class="button product-cta"
                          @click="addToCart(column.bundle)"
                        >
                          Add bundle to cart
                        </button>
                        <p class="product-column-bundle-note">
                          Bundles everything above.{{
                            column.bundleNote ? ` ${column.bundleNote}` : ''
                          }}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="publications-band publications-notes">
            <div class="publications-notes-heading">
              <h2 class="publications-notes-title">Custom work</h2>
              <p class="publications-notes-sublabel">Priced on request</p>
            </div>
            <div class="publications-notes-body">
              <p class="publications-custom-text">
                Specific country time series and remittance corridors, expert consultations, advance
                access up to 72 hours before public release, country and corridor studies, Global
                Finance Factsheets, projections and policy briefs.
              </p>
              <a
                href="mailto:contact@rathaglobal.com?subject=Custom%20work"
                class="product-text-link"
                >Ask about custom work<span class="product-text-link-arrow" aria-hidden="true"
                  >&nbsp;&rarr;</span
                ></a
              >

              <div class="publications-smallprint">
                <p>Open Access: citation required when quoting from the report or data.</p>
                <p>
                  <a href="https://nexteraglobal.io/" target="_blank" rel="noopener"
                    >Nextera Global Association</a
                  >
                  members receive a discount.
                </p>
                <p class="publications-disclaimer">
                  Ratha Global is an independent firm with no affiliation with any government,
                  international organization or remittance company. It supports public and private
                  sector clients in the areas of remittances, diaspora finance, credit enhancement,
                  and innovative capital solutions.
                </p>
              </div>
            </div>
          </div>
        </template>
      </div>
    </section>
  </main>
</template>

<style scoped>
/* A row of tier links just above the board. */
.tier-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 2.75rem;
  margin: 2rem 0 0;
}

.tier-tab {
  padding: 0.35rem 0 0.45rem;
  border-bottom: 2px solid transparent;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-decoration: none;
  text-transform: uppercase;
  transition:
    color 160ms ease,
    border-color 160ms ease;
}

.tier-tab:hover,
.tier-tab:focus-visible {
  color: var(--color-indigo);
}

.tier-tab-active {
  border-bottom-color: var(--color-terracotta);
  color: var(--color-indigo);
}

@media (max-width: 760px) {
  .tier-tabs {
    flex-wrap: nowrap;
    gap: 1.5rem;
  }

  .tier-tab {
    font-size: 0.7rem;
    letter-spacing: 0.06em;
    white-space: nowrap;
  }
}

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
  max-width: none;
  margin: 0 auto;
}

/* Header and notes span the page like the tier rows below and share
   their padding, the bands' colour still full width. */
.publications-band {
  /* One padding for every side of a band (--band-pad); on screens wide
     enough, the sides grow past it to hold the content to a centred
     84rem column. */
  --band-pad: clamp(2rem, 4.5vw, 4.5rem);
  --page-pad: clamp(3rem, 6vw, 6rem);
  --page-left: clamp(2.5rem, 5vw, 5rem);
  --board-inset: max(var(--band-pad), (100vw - 84rem) / 2);
  /* The tiers' report page size and inset (see .product-column-inner),
     so the notes below line up with the tiers' items. */
  --page-width: min(30vw, calc(clamp(24rem, 60vh, 36rem) * 935 / 1210));
  width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  padding: 0 var(--board-inset);
}

.publications-head {
  padding-top: 2.5rem;
  padding-bottom: 3.5rem;
}

/* Same small bold caps as the tier labels and the home banner's kicker. */
.publications-eyebrow {
  margin: 0 0 0.75rem;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.publications-eyebrow-accent {
  color: var(--color-terracotta);
}

/* Phones: the same inset as the tier rows, and just the edition in the
   eyebrow so it stays on one line. */
@media (max-width: 760px) {
  .publications-band {
    --band-pad: 2rem;
  }
}

@media (max-width: 640px) {
  .publications-eyebrow-section {
    display: none;
  }
}

#publications-title {
  margin: 0;
  font-size: clamp(2.1rem, 3.3vw, 2.6rem);
  line-height: 1.15;
  /* When it does wrap, two even lines, not one word left over. */
  text-wrap: balance;
}

/* One reading-width column: the first paragraph a slightly larger
   lead-in in ink, the second in the item descriptions' type. */
/* The intro at reading width, with Audience as a narrower column beside
   it; below 1000px Audience follows the intro instead. */
.publications-head-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 21rem);
  gap: 2rem 4rem;
  margin-top: 2.75rem;
}

.publications-main {
  max-width: 58rem;
}

@media (max-width: 1000px) {
  .publications-head-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.publications-audience {
  align-self: start;
  padding-left: 1.75rem;
  border-left: 1px solid var(--rule);
}

@media (max-width: 1000px) {
  .publications-audience {
    max-width: 48rem;
    padding: 1.5rem 0 0;
    border-left: 0;
    border-top: 1px solid var(--rule);
  }
}

/* Small bold caps, like the tier labels. */
.publications-aside-label {
  display: block;
  margin: 0 0 0.6rem;
  padding: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.publications-aside-label::after {
  display: none;
}

.publications-audience-intro {
  margin: 0 0 0.85rem;
  color: var(--color-text-soft);
  font-size: 0.88rem;
  line-height: 1.55;
}

.publications-audience-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.publications-audience-list li {
  margin: 0 0 0.6rem;
  color: var(--color-text-soft);
  font-size: 0.88rem;
  line-height: 1.5;
}

.publications-audience-list li:last-child {
  margin-bottom: 0;
}

/* The reader group in plain ink, a touch heavier than its purpose, which
   follows on the same line: quiet enough not to pull the eye from the
   intro. */
.publications-audience-list strong {
  color: var(--color-ink);
  font-weight: 500;
}

.publications-intro p {
  margin: 0 0 1rem;
  color: var(--color-text-soft);
  font-size: 1rem;
  line-height: 1.7;
}

.publications-intro .publications-lede {
  margin-bottom: 1.1rem;
  color: var(--color-ink);
  font-size: 1.16rem;
  line-height: 1.6;
}

/* How to get each kind of item, under the Audience list in the side
   column. */
.publications-how-to-buy {
  margin-top: 1.5rem;
  margin-bottom: 0;
  padding-top: 1.1rem;
  border-top: 1px solid var(--rule);
  color: var(--color-moss);
  font-size: 0.84rem;
  line-height: 1.55;
}

/* Loading boxes, where items, prices and buttons will be. */
.skeleton {
  display: block;
  border-radius: 0.25rem;
  background:
    linear-gradient(
        90deg,
        transparent 0%,
        color-mix(in srgb, var(--color-paper) 55%, transparent) 50%,
        transparent 100%
      )
      0 0 / 200% 100% no-repeat,
    color-mix(in srgb, var(--color-ink) 8%, transparent);
  animation: skeleton-shimmer 1.4s ease-in-out infinite;
}

@keyframes skeleton-shimmer {
  from {
    background-position:
      150% 0,
      0 0;
  }
  to {
    background-position:
      -50% 0,
      0 0;
  }
}

.product-item-skeleton {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.skeleton-name {
  width: min(16rem, 70%);
  height: 1.3rem;
  margin-bottom: 0.35rem;
}

.skeleton-line {
  width: 100%;
  height: 0.8rem;
}

.skeleton-line-short {
  width: 62%;
}

.skeleton-price {
  width: min(12rem, 55%);
  height: 2.25rem;
  margin-top: 0.9rem;
}

.skeleton-price-figure {
  width: 5.5rem;
  height: 1.3rem;
}

.skeleton-price-fee {
  width: 8rem;
  height: 0.7rem;
}

.skeleton-button {
  width: 11rem;
  height: 2.75rem;
}

@media (prefers-reduced-motion: reduce) {
  .skeleton {
    animation: none;
  }
}

/* Under the board, as one more row: its heading at the left inset like a
   tier's, the text straight under it across the band. */
.publications-notes {
  padding-top: var(--band-pad);
  padding-bottom: var(--band-pad);
  border-top: 1px solid var(--rule);
}

.publications-notes-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.9rem;
  margin-bottom: 1.5rem;
}

.publications-notes-title {
  display: block;
  margin: 0;
  padding: 0;
  font-size: 1.4rem;
}

.publications-notes-title::after {
  display: none;
}

.publications-notes-sublabel {
  margin: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.publications-custom-text {
  margin: 0 0 0.6rem;
  color: var(--color-text-soft);
  font-size: 0.98rem;
  line-height: 1.6;
}

.publications-smallprint {
  margin-top: 2.5rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--rule);
}

.publications-smallprint p {
  margin: 0 0 0.4rem;
  color: var(--color-moss);
  font-size: 0.82rem;
  line-height: 1.5;
}

.publications-smallprint .publications-disclaimer {
  margin: 1rem 0 0;
  color: var(--color-brass);
}

.products-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
}

.products-header-link {
  flex-shrink: 0;
  margin-top: 0.6rem;
}

/* The tiers stacked one above another, each a full-width row: its image
   on the left, then the heading, items and bundle action beside it. The
   rows share one frame with dividers between them, so the page still
   reads as one comparison. On narrow screens the image goes on top. */
.product-board-wrap {
  margin-top: 2.25rem;
}

.product-board {
  display: flex;
  flex-direction: column;
  background: var(--color-paper);
}

/* The tiers, edge to edge out of the page's text column, with no
   frame; their own side inset lines content up clear of the edges. */
.product-board-track {
  /* One padding for every side of a band (--band-pad); on screens wide
     enough, the sides grow past it to hold the content to a centred
     84rem column. */
  --band-pad: clamp(2rem, 4.5vw, 4.5rem);
  --page-pad: clamp(3rem, 6vw, 6rem);
  --page-left: clamp(2.5rem, 5vw, 5rem);
  --board-inset: max(var(--band-pad), (100vw - 84rem) / 2);
  position: relative;
  width: 100vw;
  margin-top: 0;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  border-top: 1px solid var(--rule);
}

.product-board-track > .product-board-wrap {
  margin-top: 0;
}

.product-column {
  overflow: hidden;
  scroll-margin-top: 0;
}

/* The tiers deepen down the page, a deeper step of the banner tone per tier:
   Open Access on paper, Professional a little darker, Enterprise darker
   again, so the background climbs with the tiers. Quiet enough for the type
   and terracotta buttons to stay crisp; the header and notes stay on paper. */
.product-column-open {
  background: var(--color-paper);
}

.product-column-professional {
  background: var(--band-1);
}

.product-column-enterprise {
  background: var(--band-2);
}

/* Each tier fades up once as it first comes into view (see
   revealObserver). */
.product-column-inner > * {
  opacity: 0;
  transform: translateY(1.5rem);
  transition:
    opacity 700ms ease,
    transform 900ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

.product-column-revealed > * {
  opacity: 1;
  transform: none;
}

.product-column-revealed > .product-column-header {
  transition-delay: 0ms;
}

.product-column-revealed > .product-column-body {
  transition-delay: 120ms;
}

.product-column-revealed > .product-column-bundle {
  transition-delay: 220ms;
}

@media (prefers-reduced-motion: reduce) {
  .product-column-inner > * {
    opacity: 1;
    transform: none;
    transition: none;
  }
}

.product-column-inner {
  /* The report page, one size for every tier: large, most of the
     window's height (24-36rem) as long as that's no wider than 30vw.
     The tier's name runs across the top, --page-pad from the band's top
     edge; the page sits under it, --page-left from the band's left edge
     and at least --page-pad from its bottom, and the items run beside
     it, centred above the bundle action. */
  --page-width: min(30vw, calc(clamp(24rem, 60vh, 36rem) * 935 / 1210));
  --page-height: calc(var(--page-width) * 1210 / 935);
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: calc(var(--header-space, 4rem) + var(--page-height) + 2 * var(--page-pad));
  padding: var(--page-pad) var(--band-pad) var(--page-pad)
    calc(var(--page-left) + var(--page-width) + var(--band-pad));
}

/* The report page by the band's left edge, under the tier's name. */
.product-column-image {
  position: absolute;
  top: calc(var(--page-pad) + var(--header-space, 0px));
  left: var(--page-left);
  width: var(--page-width);
  height: var(--page-height);
  margin: 0;
}

/* The page at its own shape: full height when the width allows, else a
   little shorter and centred, never boxed in white. */
.product-column-image img {
  display: block;
  /* Parallax: drifts a little against the scroll (see updateTiers). */
  transform: translateY(var(--parallax, 0px));
  will-change: transform;
  width: 100%;
  height: auto;
  max-height: 100%;
  object-fit: contain;
  border: 1px solid var(--rule);
  box-shadow: 0 6px 18px color-mix(in srgb, var(--color-ink) 8%, transparent);
}

/* The open tier fills the window (see measureDeck); its items sit in the
   middle of the space between the heading and the bundle action. */
.product-column-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
}

/* Narrower: a small page thumbnail beside the heading instead. */
@media (max-width: 760px) {
  .product-column-inner {
    display: block;
    min-height: 0;
    padding: var(--band-pad) var(--board-inset, 2rem);
  }

  .product-column-image {
    position: static;
    display: block;
    float: left;
    width: 4.75rem;
    height: auto;
    margin: 0 1.25rem 1rem 0;
  }

  .product-column-image img {
    height: auto;
    transform: none;
  }

  .product-column-inner .product-column-header {
    display: block;
    margin: 0 0 1.75rem;
  }

  /* Beside the thumbnail, centred on it; the edition choice goes under
     both. */
  .product-column-inner .product-column-heading {
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    min-height: 6.15rem;
  }

  .product-column-inner .product-column-editions {
    clear: both;
    margin: 0.25rem 0 0;
  }

  .product-column-body {
    clear: both;
  }
}

@media (max-width: 760px) {
  .product-board-track {
    --band-pad: 2rem;
  }

  .product-column-inner {
    padding: var(--band-pad) var(--board-inset, 1.25rem);
  }
}

.product-column-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  /* Out over the report page, so the tier's name sits above it, lined up
     with its left edge (the page's top follows it: --header-space). */
  margin: 0 0 2rem calc(-1 * (var(--page-width) + var(--band-pad)));
}

/* Tier name and who it's for on one line. */
.product-column-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.9rem;
}

.product-column-title {
  margin: 0;
  font-size: 1.4rem;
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

/* The tier's one loud action, just under its items, with a quiet line
   beside it on what the bundle covers. */
.product-column-bundle {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.5rem;
  padding-top: 2rem;
}

.product-column-bundle .product-cta {
  margin-top: 0;
}

.product-column-bundle-note {
  flex: 1 1 14rem;
  margin: 0;
  max-width: 30rem;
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
  border-top: 1px solid var(--rule-soft);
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
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
  gap: 1.75rem 2rem;
}

/* Phones and narrow windows: one item per row in every tier. */
@media (max-width: 900px) {
  .product-column-list {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* A tier with featured items: its own item (Enterprise: the matrix)
   takes the left column at full height, and the rest stack on the right,
   each under a thin rule with a small eyebrow. */
.product-column-list-featured {
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  grid-auto-flow: row dense;
  gap: 2rem 3rem;
}

.product-column-list-featured > .product-item {
  grid-column: 2;
  padding-top: 1rem;
  border-top: 1px solid color-mix(in srgb, var(--color-ink) 18%, transparent);
}

.product-column-list-featured > .product-item-exclusive {
  grid-column: 1;
  grid-row: span 2;
  border-top: 2px solid var(--color-terracotta);
}

/* Spanning both rows, this item is much taller than its text: keep its
   price and cart just under the description rather than at its foot. */
.product-item-exclusive .product-buy {
  margin-top: 1.25rem;
}

.product-eyebrow {
  margin: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.product-eyebrow-exclusive {
  color: var(--color-terracotta);
}

@media (max-width: 900px) {
  .product-column-list-featured {
    grid-template-columns: minmax(0, 1fr);
  }

  .product-column-list-featured > .product-item,
  .product-column-list-featured > .product-item-exclusive {
    grid-column: 1;
    grid-row: auto;
  }
}

/* A plain block in the tier's row (no border/shadow/hover-lift of its
   own) - one region of a shared comparison panel, not a standalone card
   competing for attention the way a catalog grid would. */
.product-item {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.product-item-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.5rem 0.75rem;
}

.product-name {
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.35;
}

/* The tier word in narrow capitals (Barlow Condensed), so it reads as a
   label on the name without widening it. */
.product-name-tier {
  color: var(--color-terracotta);
  font-family: 'Barlow Condensed', 'Arial Narrow', 'Helvetica Neue', sans-serif;
  font-size: 0.95em;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.product-name-detail {
  display: block;
  margin-top: 0.15rem;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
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
  color: var(--color-text-soft);
  font-size: 0.92rem;
  line-height: 1.55;
}

/* Fetched live from Stripe (product-price Edge Function), never
   hardcoded here - see the ref's comment in the script block. */
/* Price on its own line, then the actions with room around them. */
/* A row at the foot of the item, under a fine rule: the cart first,
   then a small divider and the price with its note under it. */
.product-buy {
  /* Two parts either side of the divider, the cart's the smaller, each
     hugging the divider; together about half the item's width from the
     left (13-22rem; the rule above still runs the item's width), so they
     spread a little on a wide item and close up on a narrow one. */
  display: grid;
  grid-template-columns: minmax(max-content, 1fr) minmax(max-content, 2.5fr);
  align-items: center;
  gap: 0.85rem 1.25rem;
  padding-right: max(0px, calc(100% - clamp(13rem, 55%, 22rem)));
  /* At the foot of the item, so prices and buttons line up across a row. */
  margin-top: auto;
  padding-top: 0.9rem;
  border-top: 1px solid var(--rule-soft);
}

.product-price {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  padding-left: 1.25rem;
  border-left: 1px solid var(--rule);
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.2;
}

/* The fee reads as an add-on, not part of the price: smaller, lighter
   and in brass rather than ink. */
.product-price-fee {
  color: var(--color-brass);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.8rem;
  font-weight: 400;
  letter-spacing: 0.01em;
}

.product-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.75rem 1.5rem;
  order: -1;
}

/* Buy now: a small solid button with no border, quieter than the tier's
   terracotta bundle action and in the same small-caps type as the tabs. */
.product-item-cta.product-buy-now {
  margin: 0;
  padding: 0.6rem 1.1rem;
  border: 0;
  background: var(--color-indigo);
  color: var(--color-on-accent);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  line-height: 1.2;
  text-transform: uppercase;
  transition: background-color 180ms ease;
}

.product-item-cta.product-buy-now:hover,
.product-item-cta.product-buy-now:focus-visible {
  border: 0;
  background: var(--color-indigo-deep);
  color: var(--color-on-accent);
}

/* Not sold online: the same slot as a price, but quieter. */
.product-price-request {
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: 1.05rem;
}

/* Bundle actions only (Buy bundle / Request bundle) - the one loud,
   full-width CTA per column, so it reads as the column's headline action
   next to product-item-cta's quieter buttons below. */
.product-cta {
  display: inline-block;
  min-width: 16rem;
  align-self: flex-start;
  margin-top: 0.3rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
  text-align: center;
}

.product-cta:hover,
.product-cta:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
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
   instead, same "Read →" convention as the site's .text-link. */
.product-text-link {
  align-self: flex-start;
  margin-top: 0.3rem;
  font-weight: 700;
  text-decoration: none;
}

/* On the heading's line, at its right end. */
.product-column-editions {
  margin: 0 0 0 auto;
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

/* Phones. */
@media (max-width: 640px) {
  /* The same 1.5rem side gutter as the rest of the site's pages. */
  .publications-band,
  .product-board-track {
    --band-pad: 1.5rem;
  }

  /* Each tier's one loud action across the full width, rather than a
     fixed 16rem block at the left with empty space beside it. */
  .product-column-bundle .product-cta,
  .product-column-bundle .skeleton-button {
    width: 100%;
    min-width: 0;
  }

  .product-column-bundle-note {
    flex-basis: 100%;
  }

  /* An item's price, then its cart (and Buy now) just after it.
     No rule of its own above them: next to the rules between items it
     read as the divider to the next item, so the price looked like the
     start of the item below. */
  .product-buy {
    grid-template-columns: auto auto;
    justify-content: start;
    column-gap: 1.5rem;
    padding-top: 0.35rem;
    padding-right: 0;
    border-top: none;
  }

  .product-price {
    padding-left: 0;
    border-left: none;
  }

  .product-actions {
    order: 0;
    justify-content: flex-start;
  }

  /* A thin rule between a tier's items, the one Enterprise's items
     already have (none above the first or below the last), with the gap
     split either side of it. */
  .product-column-list:not(.product-column-list-featured) {
    row-gap: 1.5rem;
  }

  .product-column-list:not(.product-column-list-featured) > .product-item + .product-item {
    padding-top: 1.5rem;
    border-top: 1px solid color-mix(in srgb, var(--color-ink) 18%, transparent);
  }

  /* Three tier tabs spread across the width, on one line. */
  .tier-tabs {
    justify-content: space-between;
    gap: 1rem;
  }
}

/* The narrowest phones: tighter tab type so ENTERPRISE isn't clipped. */
@media (max-width: 360px) {
  .tier-tabs {
    gap: 0.75rem;
  }

  .tier-tab {
    font-size: 0.64rem;
    letter-spacing: 0.03em;
  }
}
</style>
