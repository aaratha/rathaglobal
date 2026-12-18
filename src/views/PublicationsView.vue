<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { OPEN_ACCESS_REPORT_PDF, OPEN_ACCESS_REPORT_SLUG } from '../lib/openAccess'
import { CURRENT_EDITION_ID, TIERS, type Tier } from '../lib/tiers'
import { fetchLivePrice, type LivePrice } from '../lib/livePrices'
import { useCart } from '../composables/useCart'
import EditionTabs from '../components/edition-tabs.vue'
import CartToggle from '../components/cart-toggle.vue'

// Labels, users and editions come from lib/tiers.ts, shared with
// SubscribeView's comparison table. bundleNote is an optional line after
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
      'Estimated 2026 remittance flows in about 9,400 sender-to-recipient corridors among 218 economies: the bilateral detail behind the country totals.',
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

// "Bilateral remittance matrix (about 9,400 corridors)" shows as the name
// with its bracketed detail on a small line beneath, so names stay short
// enough for three items side by side.
// A trailing "Pro" or "Enterprise" is split off too, to show in the
// accent colour.
function splitName(name: string): { main: string; tierWord: string; detail: string } {
  const match = /^(.*?)\s*\((.+)\)$/.exec(name)
  const head = match ? match[1]! : name
  const rawDetail = match ? match[2]! : ''
  const tierMatch = /^(.*)\s(Pro|Enterprise)$/.exec(head)
  return {
    main: tierMatch ? tierMatch[1]! : head,
    tierWord: tierMatch ? tierMatch[2]! : '',
    detail: rawDetail.charAt(0).toUpperCase() + rawDetail.slice(1),
  }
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
// (only tiers with more than one edition have tabs - Enterprise, for now).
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

// ?buy=<slug> is a Buy now that had to detour first: a signed-in buyer
// with an incomplete profile goes through the complete-profile page with
// /publications?buy=<slug> as the return address, so checkout starts by
// itself once they're back. (Signed-out visitors buy through the cart,
// whose checkout handles sign-up.) Read once,
// then stripped like ?checkout= so a refresh doesn't start it twice.
const pendingBuySlug = typeof route.query.buy === 'string' ? route.query.buy : null

function buyReturnPath(slug: string) {
  return `/publications?buy=${encodeURIComponent(slug)}`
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
      const price = await fetchLivePrice(product.slug)
      if (price) prices.value = { ...prices.value, [product.slug]: price }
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
// Each tier shows a page of the report as tall as its card. The card's
// height comes from its text (the page is positioned out of flow), so
// measure it and size the page's width from the page's proportions.
// Widening the page narrows the text and can make the card taller; only
// accept a shrink when it's large, so a line wrapping back and forth
// can't make this flip between two sizes. Below 1100px the page sits
// above the text instead (CSS), and this width isn't used.
const PAGE_ASPECT = 935 / 1210
const pageWidths = new WeakMap<Element, number>()
const pageObserver =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver((entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement
          const style = getComputedStyle(el)
          // The tier's heading runs full width above the page image, so
          // the image gets the height below it.
          const header = el.querySelector<HTMLElement>('.product-column-header')
          const headerSpace = header
            ? header.offsetHeight + parseFloat(getComputedStyle(header).marginBottom)
            : 0
          el.style.setProperty('--header-space', `${headerSpace}px`)
          const inner =
            el.clientHeight -
            parseFloat(style.paddingTop) -
            parseFloat(style.paddingBottom) -
            headerSpace
          // At most a quarter of the card (and 24rem), so the text keeps room.
          const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
          const width = Math.round(Math.min(inner * PAGE_ASPECT, el.clientWidth * 0.25, 24 * rem))
          const last = pageWidths.get(el)
          if (last !== undefined && width <= last && last - width < 40) continue
          pageWidths.set(el, width)
          el.style.setProperty('--page-width', `${width}px`)
        }
      })

function observeColumn(el: unknown) {
  if (el instanceof HTMLElement) pageObserver?.observe(el)
}

onBeforeUnmount(() => pageObserver?.disconnect())

// The board is a stage pinned in the window while the page scrolls past
// a tall track. One tier is open at a time; the others are slim bars with
// their names. Each tier gets its own stretch of the track: a still
// deadzone, then (if it's taller than the stage) its content scrolling
// with the page, another deadzone, then a hand-off zone. Crossing the
// middle of a hand-off swaps the open tier with a timed animation (CSS
// transitions), with some slack either side so it can't flutter. Nothing
// outside the stage changes size, so the page itself never jumps.
const trackEl = ref<HTMLElement | null>(null)
const barEls = new Map<Tier, HTMLElement>()
const panelEls = new Map<Tier, HTMLElement>()
const innerEls = new Map<Tier, HTMLElement>()
const openTierId = ref<Tier>(TIER_COLUMNS[0]!.tier)

interface DeckLayout {
  order: Tier[]
  bar: number
  // Per tier: visible height when open, and how much more it scrolls.
  shown: number[]
  overflow: number[]
  // Where each tier's stretch starts on the track, and the track's length.
  starts: number[]
  scroll: number
  hold: number
  handoff: number
}
let deck: DeckLayout | null = null
let deckFrame = 0

function registerPart(map: Map<Tier, HTMLElement>, tier: Tier, el: unknown) {
  if (el instanceof HTMLElement) map.set(tier, el)
  else map.delete(tier)
}

function registerInner(tier: Tier, el: unknown) {
  registerPart(innerEls, tier, el)
  observeColumn(el)
  if (el instanceof HTMLElement) deckResize?.observe(el)
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n))
}

function measureDeck() {
  const track = trackEl.value
  const order = columns.value.map((c) => c.tier)
  if (!track || order.some((t) => !innerEls.get(t) || !barEls.get(t))) return
  const vh = window.innerHeight
  // Bars are 3.5rem (CSS); read it from the font size, since the open
  // tier's bar is folded to nothing.
  const bar = 3.5 * parseFloat(getComputedStyle(document.documentElement).fontSize)
  // While pinned the stage fills the window: the other tiers' bars, and
  // the open tier in all the room left. Borders are whatever the stage's
  // height has beyond its bars and panels.
  const stageEl = track.firstElementChild as HTMLElement | null
  const parts = order.reduce(
    (sum, t) => sum + barEls.get(t)!.offsetHeight + (panelEls.get(t)?.offsetHeight ?? 0),
    0,
  )
  const borders = Math.max(0, (stageEl?.offsetHeight ?? parts) - parts)
  const room = Math.max(vh - (order.length - 1) * bar - borders, 240)
  // Each open tier fills that room; a taller one scrolls through the rest.
  const inners = order.map((t) => innerEls.get(t)!)
  inners.forEach((el) => (el.style.minHeight = ''))
  const heights = inners.map((el) => Math.max(el.offsetHeight, room))
  inners.forEach((el) => (el.style.minHeight = `${room}px`))
  const shown = heights.map(() => room)
  const overflow = heights.map((h, i) => h - shown[i]!)
  const hold = Math.round(vh * 0.25)
  const handoff = Math.round(vh * 0.5)
  const starts: number[] = []
  let at = 0
  order.forEach((_, i) => {
    starts.push(at)
    at += (i === 0 ? 0 : hold) + overflow[i]! + (i === order.length - 1 ? 0 : hold + handoff)
  })
  deck = { order, bar, shown, overflow, starts, scroll: at, hold, handoff }
  // Stage: the bars plus the open tier (the window's height). Track: the
  // stage plus the scroll it plays over.
  const stage = (order.length - 1) * bar + room + borders
  track.style.setProperty('--stage-height', `${Math.ceil(stage)}px`)
  track.style.height = `${Math.ceil(stage + at)}px`
  updateDeck()
  applyAnchor()
}

function updateDeck() {
  deckFrame = 0
  const track = trackEl.value
  if (!track || !deck) return
  const { order, bar, shown, overflow, starts, hold, handoff } = deck
  const x = clamp(-track.getBoundingClientRect().top, 0, deck.scroll)
  const readFrom = (i: number) => starts[i]! + (i === 0 ? 0 : hold)
  // The trigger between tier i and i+1: the middle of its hand-off zone.
  const trigger = (i: number) => readFrom(i) + overflow[i]! + hold + handoff / 2
  const slack = handoff * 0.3
  let idx = Math.max(0, order.indexOf(openTierId.value))
  while (idx < order.length - 1 && x > trigger(idx) + slack) idx++
  while (idx > 0 && x < trigger(idx - 1) - slack) idx--
  if (order[idx] !== openTierId.value) openTierId.value = order[idx]!
  order.forEach((tier, i) => {
    const isOpen = i === idx
    barEls.get(tier)!.style.height = isOpen ? '0px' : `${bar}px`
    panelEls.get(tier)!.style.height = isOpen ? `${shown[i]}px` : '0px'
    // A tier taller than the stage scrolls with the page while open.
    const offset = clamp(x - readFrom(i), 0, overflow[i]!)
    innerEls.get(tier)!.style.transform = `translateY(${(-offset).toFixed(1)}px)`
  })
}

function scheduleDeck() {
  if (!deckFrame) deckFrame = requestAnimationFrame(updateDeck)
}

let measureFrame = 0
function scheduleMeasure() {
  if (!measureFrame) {
    measureFrame = requestAnimationFrame(() => {
      measureFrame = 0
      measureDeck()
    })
  }
}

const deckResize =
  typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleMeasure)

// Tap a bar: scroll to the start of that tier's stretch, just past the
// deadzone, so it's fully open.
// "Open Access" -> "open-access": the hash that opens that tier.
function tierAnchor(tier: Tier) {
  const label = TIER_COLUMNS.find((c) => c.tier === tier)?.label ?? tier
  return label.toLowerCase().replace(/\s+/g, '-')
}

function goToTier(tier: Tier) {
  // Straight to history, not the router: the router would try to scroll
  // to an element with that id, and the board's position is openTier's.
  window.history.replaceState(window.history.state, '', `#${tierAnchor(tier)}`)
  openTier(tier)
}

// A link straight to a tier (/publications#enterprise) jumps there once
// the board has been measured the first time.
let pendingAnchor = true
function applyAnchor() {
  if (!pendingAnchor || !deck) return
  pendingAnchor = false
  const hash = route.hash.slice(1)
  const tier = deck.order.find((t) => tierAnchor(t) === hash)
  if (tier) openTier(tier, true)
}

function openTier(tier: Tier, instant = false) {
  const track = trackEl.value
  if (!track || !deck) return
  const i = deck.order.indexOf(tier)
  const y =
    track.getBoundingClientRect().top + window.scrollY + deck.starts[i]! + (i === 0 ? 0 : deck.hold)
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: y, behavior: reduce || instant ? 'instant' : 'smooth' })
}

onMounted(() => {
  window.addEventListener('scroll', scheduleDeck, { passive: true })
  window.addEventListener('resize', scheduleMeasure)
})

watch(trackEl, (el) => {
  if (el) scheduleMeasure()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(deckFrame)
  cancelAnimationFrame(measureFrame)
  deckResize?.disconnect()
  window.removeEventListener('scroll', scheduleDeck)
  window.removeEventListener('resize', scheduleMeasure)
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
        <div class="products-header">
          <div>
            <p class="eyebrow">Publications</p>
            <h1 id="publications-title">Reports &amp; Data</h1>
          </div>
          <RouterLink
            v-if="user"
            to="/account/owned"
            class="product-text-link products-header-link"
          >
            Your products<span class="product-text-link-arrow" aria-hidden="true"
              >&nbsp;&rarr;</span
            >
          </RouterLink>
        </div>
        <p>
          The Open Access report is free to download, no account needed.
          <template v-if="hasSelfServe">
            Items with a price below can be bought online by card, with a free account.
          </template>
          Add anything else to your cart to request access, and we'll reply by email. For what the
          report and database cover, see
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
        <!-- A scroll track: the board pins while the page scrolls through
             it, and the scroll position decides which tier is open (see
             updateDeck). -->
        <template v-else>
          <!-- Quick links to each tier, above the board: each one scrolls
               to where that tier is open (#open-access, #professional,
               #enterprise also work as links from elsewhere). -->
          <nav class="tier-tabs" aria-label="Product tiers">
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
          <div ref="trackEl" class="product-board-track" data-fills-screen>
            <div class="product-board-wrap">
              <div class="product-board">
                <div
                  v-for="column in columns"
                  :key="column.tier"
                  class="product-column"
                  :class="`product-column-${column.tier}`"
                >
                  <button
                    :ref="(el) => registerPart(barEls, column.tier, el)"
                    type="button"
                    class="product-column-bar"
                    :tabindex="openTierId === column.tier ? -1 : 0"
                    :aria-hidden="openTierId === column.tier"
                    @click="openTier(column.tier)"
                  >
                    <span class="product-column-bar-label">{{ column.label }}</span>
                    <span class="product-column-bar-meta">{{
                      column.editions.length > 1 ? column.users : column.sublabel
                    }}</span>
                    <span class="product-column-bar-icon" aria-hidden="true"></span>
                  </button>
                  <div
                    :ref="(el) => registerPart(panelEls, column.tier, el)"
                    class="product-column-panel"
                  >
                    <div
                      :ref="(el) => registerInner(column.tier, el)"
                      class="product-column-inner"
                      :inert="openTierId !== column.tier || undefined"
                    >
                      <figure class="product-column-image">
                        <img :src="column.image.src" :alt="column.image.alt" loading="lazy" />
                      </figure>
                      <div class="product-column-header">
                        <div class="product-column-heading">
                          <h2 class="product-column-title">{{ column.label }}</h2>
                          <p class="product-column-sublabel">
                            {{ column.editions.length > 1 ? column.users : column.sublabel }}
                          </p>
                        </div>
                        <EditionTabs
                          v-if="column.editions.length > 1"
                          v-model="editionChoice[column.tier]"
                          :editions="column.editions"
                          :label="`${column.label} editions`"
                          class="product-column-editions"
                        />
                      </div>

                      <div class="product-column-body">
                        <p
                          v-if="!column.bundle && column.products.length === 0"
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
                              <template v-else-if="isSelfServe(product)">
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
                        <button
                          v-else-if="user && isSelfServe(column.bundle)"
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
  justify-content: center;
  gap: 0.5rem 3.5rem;
  margin: 0.5rem 0 1.75rem;
}

.tier-tab {
  padding: 0.35rem 0 0.45rem;
  border-bottom: 2px solid transparent;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 1rem;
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
    font-size: 0.8rem;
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

/* The stage pins at the top of the window for the length of the track
   (see updateDeck); heights below are set per frame from the scroll. */
.product-board-track {
  /* Edge to edge, out of the page's text column, with no frame: the tiers
     are the screen while it's pinned. Its own side inset lines content up
     clear of the edges. */
  --board-inset: max(2rem, 5vw);
  position: relative;
  width: 100vw;
  margin-top: 2.25rem;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  border-top: 1px solid rgba(168, 137, 88, 0.35);
}

.product-board-track > .product-board-wrap {
  position: sticky;
  top: 0;
  margin-top: 0;
  background: var(--color-paper);
}

.product-column-panel {
  overflow: hidden;
  transition: height 520ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

.product-column-inner {
  transition: opacity 360ms ease 120ms;
}

/* Folded: the content fades first, then the panel closes. */
.product-column-inner[inert] {
  opacity: 0;
  transition: opacity 200ms ease;
}

@media (prefers-reduced-motion: reduce) {
  .product-column-panel,
  .product-column-bar,
  .product-column-inner {
    transition: none;
  }
}

.product-column-bar {
  display: flex;
  align-items: center;
  gap: 1rem;
  width: 100%;
  height: 3.5rem;
  padding: 0 var(--board-inset, 2.75rem);
  overflow: hidden;
  border: 0;
  background: transparent;
  color: var(--color-indigo);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    height 520ms cubic-bezier(0.22, 0.61, 0.36, 1),
    opacity 300ms ease,
    background-color 180ms ease;
}

.product-column-bar[aria-hidden='true'] {
  opacity: 0;
}

.product-column + .product-column {
  border-top: 1px solid rgba(168, 137, 88, 0.35);
}

.product-column-bar:hover,
.product-column-bar:focus-visible {
  background: #ebe4d6;
}

.product-column-bar:focus-visible {
  outline: 2px solid var(--color-indigo);
  outline-offset: -2px;
}

.product-column-bar-label {
  font-family: var(--font-serif);
  font-size: 1.2rem;
  font-weight: 700;
  white-space: nowrap;
}

.product-column-bar-meta {
  overflow: hidden;
  color: var(--color-moss);
  font-size: 0.9rem;
  white-space: nowrap;
  text-overflow: ellipsis;
}

/* A small chevron: "open this tier". */
.product-column-bar-icon {
  flex: none;
  width: 0.55rem;
  height: 0.55rem;
  margin-left: auto;
  border-top: 1.5px solid currentColor;
  border-left: 1.5px solid currentColor;
  transform: translateY(-0.15rem) rotate(225deg);
}

.product-column-inner {
  --page-width: 17rem;
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 2.5rem var(--board-inset, 2.75rem) 2rem
    calc(var(--board-inset, 2.75rem) + var(--page-width) + 3rem);
}

/* A report page, as tall as the card below its heading (see
   observeColumn). */
.product-column-image {
  position: absolute;
  top: calc(2.5rem + var(--header-space, 0px));
  bottom: 2rem;
  left: var(--board-inset, 2.75rem);
  display: flex;
  align-items: center;
  width: var(--page-width);
  margin: 0;
}

/* The page at its own shape: full height when the width allows, else a
   little shorter and centred, never boxed in white. */
.product-column-image img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 100%;
  object-fit: contain;
  border: 1px solid rgba(168, 137, 88, 0.3);
  box-shadow: 0 6px 18px rgba(23, 33, 31, 0.08);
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
@media (max-width: 1100px) {
  .product-column-inner {
    display: block;
    padding: 2.25rem var(--board-inset, 2rem);
  }

  .product-column-image {
    position: static;
    display: block;
    float: left;
    width: 4.75rem;
    margin: 0 1.25rem 1rem 0;
  }

  .product-column-image img {
    height: auto;
  }

  .product-column-inner .product-column-header {
    display: block;
    margin: 0 0 1.75rem;
  }

  /* Beside the thumbnail, centred on it; the edition tabs go under both. */
  .product-column-inner .product-column-heading {
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    min-height: 6.15rem;
  }

  .product-column-inner .product-column-editions {
    clear: both;
    padding-top: 0.5rem;
  }

  .product-column-body {
    clear: both;
  }
}

@media (max-width: 760px) {
  .product-board-track {
    --board-inset: 1.5rem;
  }

  .product-column-inner {
    padding: 2rem var(--board-inset, 1.25rem);
  }

  .product-column-bar {
    gap: 0.75rem;
    padding: 0 var(--board-inset, 1.25rem);
  }

  .product-column-bar-label {
    font-size: 1.05rem;
  }
}

.product-column-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 0.75rem 2rem;
  /* Out over the page image, so the open tier's name lines up with the
     folded tiers' names in their bars. */
  margin: 0 0 2.25rem calc(-1 * (var(--page-width) + 3rem));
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

/* The tier's one loud action, at the foot of the card, with a quiet
   line beside it on what the bundle covers. */
.product-column-bundle {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.5rem;
  margin-top: auto;
  padding-top: 1.75rem;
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
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
  gap: 1.75rem 2rem;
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
  border-top: 1px solid rgba(23, 33, 31, 0.18);
}

.product-column-list-featured > .product-item-exclusive {
  grid-column: 1;
  grid-row: span 2;
  border-top: 2px solid var(--color-terracotta);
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

@media (max-width: 760px) {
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

.product-name-tier {
  color: var(--color-terracotta);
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
  color: #4a5551;
  font-size: 0.92rem;
  line-height: 1.55;
}

/* Fetched live from Stripe (product-price Edge Function), never
   hardcoded here - see the ref's comment in the script block. */
/* Price on its own line, then the actions with room around them. */
.product-buy {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  /* At the foot of the item, so prices and buttons line up across a row. */
  margin-top: auto;
  padding-top: 0.6rem;
}

.product-price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.15rem 0.5rem;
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
  gap: 0.75rem 1.5rem;
}

/* Buy now: a small solid button with no border, quieter than the tier's
   terracotta bundle action and in the same small-caps type as the tabs. */
.product-item-cta.product-buy-now {
  margin: 0;
  padding: 0.6rem 1.1rem;
  border: 0;
  background: var(--color-indigo);
  color: var(--color-paper);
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
  background: #1a2d40;
  color: var(--color-paper);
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

.product-column-editions {
  margin: 0;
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
