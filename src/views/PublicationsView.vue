<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import {
  OPEN_ACCESS_REPORT_PDF,
  OPEN_ACCESS_REPORT_SLUG,
  SHOW_OPEN_ACCESS,
} from '../lib/openAccess'
import {
  EDITIONS,
  SUBSCRIPTION_DISCOUNT_PERCENT,
  TIERS,
  type Tier,
  type TierInfo,
} from '../lib/tiers'
import { fetchLivePrice, payFirstTrial, type LivePrice } from '../lib/livePrices'
import GuestEmailDialog from '../components/guest-email-dialog.vue'
import { goToCheckout } from '../lib/checkoutRedirect'
import { splitName } from '../lib/productName'
import ProductInfo from '../components/product-info.vue'
import CountryInput from '../components/country-input.vue'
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

// The page, top to bottom: the three products in one row (the report,
// the country time series, the bilateral matrix), the two bundles in the
// row below (Professional: report + time series; Enterprise: all three),
// then the free Open Access report. Names and descriptions come live from
// the products table; the slugs here only set where each one goes.
// No prices here, ever: this repository is public.
const PRODUCT_ROW = ['grr-report', 'country-time-series', 'bilateral-remittance-matrix']
const BUNDLE_ROW = ['professional-bundle', 'enterprise-bundle']
// The one product only Enterprise has, marked as such on its card.
const MATRIX_SLUG = 'bilateral-remittance-matrix'
// In the catalogue but without a card: the Enterprise time series (with
// the 2027 forecast) comes only inside the Enterprise Bundle, which names
// it; the Open Access report has its own section at the bottom.
const NO_CARD = ['country-time-series-enterprise', OPEN_ACCESS_REPORT_SLUG]

// Short lines that replace a product's catalogue description on its card,
// and a line under the description where a card needs one.
const CARD_NOTES: Record<string, string> = {
  'professional-bundle': 'The report and the country data together, for one named user.',
  'enterprise-bundle':
    'All three together: the report, the country data with the 2027 forecast, and the bilateral matrix, for up to 10 named users.',
  'bilateral-remittance-matrix':
    'The bilateral detail behind the country totals: who sends how much to whom.',
}
// The flagship product, highlighted on its card.
const FLAGSHIP_SLUG = 'grr-report'
// What each product card lists under "Includes", one short line each,
// in the wording of the products' own descriptions. No prices here.
const CARD_INCLUDES: Record<string, string[]> = {
  'grr-report': [
    '63 pages in four parts, with annexes',
    '2026 estimates and a 2027 forecast',
    'Your name and license number on every page',
  ],
  'country-time-series': [
    'Inward and outward remittances, 218 economies',
    '2000 to 2025, with 2026 estimates',
    'Remittances as a share of GDP',
  ],
  'bilateral-remittance-matrix': [
    '9,369 sender-to-recipient corridors',
    'Estimated 2026 flows among 218 economies',
    'Region and income group of both sides',
  ],
}
const CARD_FOOTNOTES: Record<string, string> = {
  'country-time-series':
    'The Enterprise version, with the 2027 forecast, comes in the Enterprise Bundle.',
  'bilateral-remittance-matrix': 'Available with an Enterprise license, on request.',
}
const OPEN_ACCESS_NOTE =
  'The Open Access edition of the Global Remittances Report provides, twice a year in June and December, an independent and authoritative account of remittance flows worldwide. Each edition updates the latest estimates for 218 economies, reviews the developments that have shaped flows since the previous edition, and presents an estimate for the current year. The first edition, in December 2026, titled "Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and Rising," covers flows through 2025, estimates for 2026, and forecasts for 2027.'

const OPEN_ACCESS_IMAGE = {
  src: '/images/publications/open-access-cover.jpg',
  alt: 'Cover of the Global Remittances Report No. 1, December 2026',
}

// Links under the intro, each jumping to its part of the page.
const JUMP_LINKS = [
  { label: 'Products', anchor: 'products' },
  { label: 'Bundles', anchor: 'bundles' },
  { label: 'Request a Price', anchor: 'request' },
  ...(SHOW_OPEN_ACCESS ? [{ label: 'Open Access', anchor: 'open-access' }] : []),
]

// Links from before this layout, when the page had one column per tier
// (the home banner, the SUBSCRIBE button, news releases), land on the
// matching card. #open-access is still a section of its own.
const HASH_ALIASES: Record<string, string> = {
  '#professional': '#grr-report',
  '#enterprise': '#enterprise-bundle',
}

interface Product {
  id: string
  slug: string
  name: string
  description: string | null
  content_url: string | null
  tier: Tier | null
  stripe_price_id: string | null
}

function tierOf(product: Pick<Product, 'tier'>): TierInfo {
  return (
    TIERS.find((t) => t.tier === (product.tier ?? 'professional')) ??
    TIERS.find((t) => t.tier === 'professional')!
  )
}

const route = useRoute()
const router = useRouter()
const { user, profile, ready, ensureProfileLoaded, isProfileComplete } = useAuth()
const products = ref<Product[]>([])
// bundle_product_id -> the item products it unlocks (schema.sql's
// bundle_items), so each bundle card can list what it includes.
const bundleItemsByBundleId = ref<Map<string, Product[]>>(new Map())
const ownedIds = ref<Set<string>>(new Set())
// Keyed by slug - fetched live from Stripe for self-serve items only (see
// lib/livePrices.ts).
const prices = ref<Record<string, LivePrice>>({})

// loading: the product list (the cards show at once, with loading boxes
// for their text). pricesLoading: the live Stripe prices, which come after
// and only fill in the price rows.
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

// ?buy=<slug> is a Buy Now that had to detour first: a signed-out visitor
// goes through sign-up (or log-in), and a signed-in buyer with an
// incomplete profile through the complete-profile page, each with
// /publications?buy=<slug> as the return address, so checkout starts by
// itself once they're back. It travels in the link (the magic-link email
// carries it), so it still works when that link opens in another browser.
// Read once, then stripped like ?checkout= so a refresh doesn't start it
// twice.
const pendingBuySlug = typeof route.query.buy === 'string' ? route.query.buy : null

// Coming back with ?buy= (signed in by now), the page itself isn't shown:
// only "Taking you to checkout…" until Stripe's page opens, so nobody sees
// the catalogue appear and wonders whether to click Buy Now again. Back
// to the normal page if it turns out there's no checkout to start (signed
// out, already owned, or an error, which then shows at the top).
const startingCheckout = ref(Boolean(pendingBuySlug))

// ?add=<slug> came from links made when the page had a cart (the home
// banner's old Buy button). There's no cart now, so it's only stripped;
// the hash those links carry still lands on the right card.

function buyReturnPath(slug: string) {
  return `/publications?buy=${encodeURIComponent(slug)}`
}

// Signed out, Buy Now goes to sign-up first (the download is licensed to
// the buyer's name, so it needs an account), with the purchase as the
// return address; the sign-up page's Log in link keeps it, for someone who
// already has an account.
function signupToBuy(product: Pick<Product, 'slug'>) {
  return { path: '/signup', query: { redirect: buyReturnPath(product.slug) } }
}

const buyNotice = ref('')

onMounted(async () => {
  const hash = HASH_ALIASES[route.hash] ?? route.hash
  if (route.query.checkout || route.query.buy || route.query.add || hash !== route.hash) {
    const rest = { ...route.query }
    delete rest.checkout
    delete rest.buy
    delete rest.add
    // Keeps the hash (#grr-report etc.), scrolled to once the cards are in.
    router.replace({ query: rest, hash })
  }

  // Not behind requiresAuth, so the router guard hasn't waited for the
  // session: someone arriving from a magic link or Google sign-in would
  // otherwise look signed out for a moment, lose their ?buy= and see no
  // Owned tags.
  await ready

  // ?buy=: checkout starts now, without waiting for the catalogue or the
  // live prices below (create-checkout-session checks the item itself).
  if (pendingBuySlug && user.value) {
    void buyNow({ slug: pendingBuySlug }).then((leaving) => {
      if (!leaving) startingCheckout.value = false
    })
  } else {
    startingCheckout.value = false
  }

  // The list, what's in each bundle, and what this visitor owns, all at
  // once.
  const [productsResult, bundleResult, ownedResult] = await Promise.all([
    supabase
      .from('products')
      .select('id, slug, name, description, content_url, tier, stripe_price_id')
      // Unlisted products (private custom bundles, see schema.sql) stay off
      // the public page; their bundle_items rows then find no product here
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

  // The cards can show now; prices fill in their rows as they arrive.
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

// An item can be bought by card exactly when the product-price Edge
// Function returns a price for it - which it only does for slugs in the
// SELF_SERVE_SLUGS Edge Function secret (shared with
// create-checkout-session). That secret is the one on/off switch; an item
// it leaves out shows "Price on request" and is requested with the form.
function isSelfServe(product: Pick<Product, 'slug'>) {
  return Boolean(prices.value[product.slug])
}

const hasSelfServe = computed(() => Object.keys(prices.value).length > 0)

// Pay-first checkout (PAY_FIRST_CHECKOUT, read through product-price): a
// signed-out Buy Now goes straight to Stripe, and the account comes by
// email afterwards. Off, it goes to sign-up first.
const payFirst = computed(() => Object.values(prices.value).some((price) => price.payFirst))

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
// True when it's leaving the page (for Stripe, or the complete-profile
// detour), false when it stayed with a notice or an error.
// Signed out with pay-first on, Buy Now first asks for the email twice
// (components/guest-email-dialog.vue), then goes on to Stripe with it.
const guestSlug = ref<string | null>(null)
function onGuestEmail(email: string) {
  const slug = guestSlug.value
  guestSlug.value = null
  if (slug) void buyNow({ slug }, email)
}

async function buyNow(product: Pick<Product, 'slug'>, guestEmail?: string): Promise<boolean> {
  buyError.value = ''
  // Signed out with pay-first on: Stripe asks for the license name, and
  // the email comes from the dialog, so there's no profile to check here.
  const guest = !user.value && payFirst.value
  if (guest && !guestEmail) {
    guestSlug.value = product.slug
    return false
  }
  if (!guest) await ensureProfileLoaded()
  if (!guest && !isProfileComplete()) {
    router.push({ path: '/complete-profile', query: { redirect: buyReturnPath(product.slug) } })
    return true
  }

  buying.value = product.slug
  const { data, error: invokeError } = await supabase.functions.invoke('create-checkout-session', {
    body: {
      slug: product.slug,
      ...(guest ? { email: guestEmail } : {}),
      ...(payFirstTrial ? { trial: true } : {}),
    },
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
      return true
    }
    if (body?.code === 'already_owned') {
      buyNotice.value = body.error ?? 'You already own this.'
      return false
    }
    buyError.value =
      body?.error ||
      "We couldn't start checkout. Please try again, or email contact@rathaglobal.com."
    return false
  }
  goToCheckout(data.url)
  return true
}

interface Card {
  slug: string
  // null while the catalogue is loading.
  product: Product | null
}

// The cards in a row, in the order above. While the catalogue loads every
// card shows as a loading box (so the page doesn't jump); after that, one
// the catalogue doesn't have drops out.
function rowCards(slugs: string[]): Card[] {
  const bySlug = new Map(products.value.map((p) => [p.slug, p]))
  return slugs.flatMap((slug) => {
    const product = bySlug.get(slug) ?? null
    return loading.value || product ? [{ slug, product }] : []
  })
}

// A listed product this page has no place for still gets a card at the
// end of the products row, rather than silently going missing.
const productCards = computed(() => {
  const placed = new Set([...PRODUCT_ROW, ...BUNDLE_ROW, ...NO_CARD])
  const others = products.value
    .filter((p) => p.tier !== 'open' && !placed.has(p.slug))
    .map((p) => ({ slug: p.slug, product: p }))
  return [...rowCards(PRODUCT_ROW), ...others]
})
const bundleCards = computed(() => rowCards(BUNDLE_ROW))

const openAccess = computed(
  () => products.value.find((p) => p.slug === OPEN_ACCESS_REPORT_SLUG) ?? null,
)

function bundleItems(bundle: Product) {
  return bundleItemsByBundleId.value.get(bundle.id) ?? []
}

// The small line above a card's name: the tier and who it's for.
function tierLine(product: Product) {
  const tier = tierOf(product)
  const exclusive = product.slug === MATRIX_SLUG
  return `${exclusive ? 'Enterprise only' : tier.label} · ${tier.users}`
}

const reduceMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function goTo(anchor: string) {
  const el = document.getElementById(anchor)
  if (!el) return
  window.history.replaceState(window.history.state, '', `#${anchor}`)
  el.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'start' })
}

// An older link followed while already on this page (the mount above
// handles arriving with one).
watch(
  () => route.hash,
  (hash) => {
    const alias = HASH_ALIASES[hash]
    if (alias) router.replace({ query: route.query, hash: alias })
  },
)

// The cards change height once the catalogue is in, after the router's
// own scroll-to-hash has run, so a link to a card or section lands here.
watch(loading, async (isLoading) => {
  if (isLoading) return
  await nextTick()
  const hash = HASH_ALIASES[route.hash] ?? route.hash
  if (hash.length > 1) {
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' })
  }
})
// The request form at the foot of the page: one box per product and
// bundle, one for adding the upcoming edition at the subscription
// discount, and one for custom work. "Send Request" opens the visitor's
// own email app with the request written out, addressed to us - nothing is
// sent from the site itself, and no account is needed.
const CONTACT_EMAIL = 'contact@rathaglobal.com'
const CUSTOM_WORK = 'custom-work'
const NEXT_EDITION = EDITIONS.find((e) => e.preorder) ?? null

// The products the form lists, in page order: the cards' products and
// bundles that are in the catalogue.
const requestable = computed(() =>
  [...productCards.value, ...bundleCards.value].flatMap((card) =>
    card.product ? [card.product] : [],
  ),
)

const requested = ref<Set<string>>(new Set())
const wantsNextEdition = ref(false)
const form = ref({ name: '', email: '', organization: '', country: '', users: '', notes: '' })
const requestError = ref('')
const requestOpened = ref(false)

function toggleRequested(slug: string, on: boolean) {
  const next = new Set(requested.value)
  if (on) next.add(slug)
  else next.delete(slug)
  requested.value = next
  requestError.value = ''
}

// "Request a Price" on a card: ticks it in the form and goes there.
function requestPrice(slug: string, nextEdition = false) {
  toggleRequested(slug, true)
  if (nextEdition) wantsNextEdition.value = true
  goTo('request')
}

// An item sold online is bought with Buy Now; in the form it's only for
// what Buy Now doesn't cover: several licenses, or paying by invoice. The
// box shows that as its sub-line; the email names it in full.
function requestName(product: Product) {
  return isSelfServe(product) ? `${product.name}: multiple licenses or invoice` : product.name
}

const requestedProducts = computed(() =>
  requestable.value.filter((p) => requested.value.has(p.slug)),
)

const hasEnterpriseRequest = computed(() =>
  requestedProducts.value.some((p) => p.tier === 'enterprise'),
)

// Fill the form from the account, once it's known (without overwriting
// anything already typed).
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

const requestMailto = computed(() => {
  const f = form.value
  const editions =
    wantsNextEdition.value && NEXT_EDITION
      ? `December 2026 and ${NEXT_EDITION.label} editions`
      : 'December 2026 edition'
  const items = requestedProducts.value.map((p) => `- ${requestName(p)} (${editions})`)
  if (requested.value.has(CUSTOM_WORK)) items.push('- Custom work')
  const lines = [
    'Hello Ratha Global,',
    '',
    "I'd like to request a price for:",
    ...items,
    '',
    `Name: ${f.name}`,
    `Email: ${f.email}`,
    `Organization: ${f.organization}`,
    `Country: ${f.country}`,
  ]
  if (hasEnterpriseRequest.value && f.users) lines.push(`Named users: ${f.users}`)
  if (f.notes.trim()) lines.push('', f.notes.trim())
  lines.push('', 'Thank you,', f.name)
  const names = requestedProducts.value.map(requestName)
  if (requested.value.has(CUSTOM_WORK)) names.push('Custom work')
  const subject = `Price request: ${names.join(', ')}`
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`
})

function sendRequest() {
  if (requestedProducts.value.length === 0 && !requested.value.has(CUSTOM_WORK)) {
    requestError.value = 'Please tick at least one item to request.'
    return
  }
  requestError.value = ''
  window.location.href = requestMailto.value
  requestOpened.value = true
}
</script>

<template>
  <main class="page-content">
    <section v-if="startingCheckout" class="checkout-starting" aria-labelledby="starting-title">
      <span class="checkout-starting-spinner" aria-hidden="true" />
      <h1 id="starting-title" class="checkout-starting-title" role="status">
        Taking you to checkout…
      </h1>
      <p class="checkout-starting-note">
        Stripe's secure payment page opens in a moment. Please keep this tab open.
      </p>
    </section>
    <section v-else aria-labelledby="publications-title">
      <div class="content-container">
        <!-- Checkout notices: at the very top, the first thing seen on
             coming back from Stripe. -->
        <div
          v-if="checkoutNotice || buyNotice || buying || buyError"
          class="publications-band publications-notices"
        >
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
          <p v-if="buying" class="checkout-notice" role="status">Taking you to secure checkout…</p>
          <p v-if="buyError" class="form-error" role="alert">{{ buyError }}</p>
        </div>
        <GuestEmailDialog
          :open="guestSlug !== null"
          :login-to="`/login?redirect=${encodeURIComponent(buyReturnPath(guestSlug ?? ''))}`"
          @submit="onGuestEmail"
          @close="guestSlug = null"
        />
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
              <!-- Quick links under the intro, each jumping to its part of
                   the page. -->
              <nav v-if="!error" class="jump-links" aria-label="On this page">
                <a
                  v-for="link in JUMP_LINKS"
                  :key="link.anchor"
                  :href="`#${link.anchor}`"
                  class="jump-link"
                  @click.prevent="goTo(link.anchor)"
                  >{{ link.label }}</a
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
                <template v-if="hasSelfServe">
                  An item with a price can be bought online by card, with a free account.
                </template>
                For anything else, tick it in the request form and we'll reply by email.
                <template v-if="SHOW_OPEN_ACCESS">
                  The Open Access report is free to download, no account needed.
                </template>
                Professional and Enterprise downloads are personalized to your name and license.
              </p>
            </aside>
          </div>
        </div>

        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <template v-else>
          <!-- Row 1: the three products. -->
          <section
            id="products"
            class="publications-band catalogue-band catalogue-band-products"
            aria-labelledby="products-title"
          >
            <div class="catalogue-heading">
              <h2 id="products-title" class="catalogue-title">Products</h2>
              <p class="catalogue-sublabel">December 2026 edition</p>
            </div>
            <ul
              class="catalogue-grid catalogue-grid-products"
              :aria-busy="loading ? 'true' : undefined"
            >
              <li
                v-for="card in productCards"
                :id="card.slug"
                :key="card.slug"
                class="catalogue-card"
                :class="{ 'catalogue-card-flagship': card.slug === FLAGSHIP_SLUG }"
              >
                <div v-if="!card.product" class="product-item-skeleton" aria-hidden="true">
                  <span class="skeleton skeleton-line skeleton-line-short" />
                  <span class="skeleton skeleton-name" />
                  <span class="skeleton skeleton-line" />
                  <span class="skeleton skeleton-line" />
                  <span class="skeleton skeleton-line skeleton-line-short" />
                  <span class="skeleton skeleton-price" />
                </div>
                <template v-else>
                  <p
                    class="product-eyebrow"
                    :class="{ 'product-eyebrow-exclusive': card.slug === MATRIX_SLUG }"
                  >
                    {{ tierLine(card.product) }}
                  </p>
                  <div class="product-item-header">
                    <h3 class="product-name">
                      {{ splitName(card.product.name).main }}
                      <span
                        v-if="splitName(card.product.name).tierWord"
                        class="product-name-tier"
                        >{{ splitName(card.product.name).tierWord }}</span
                      >
                      <span
                        v-if="splitName(card.product.name).detail"
                        class="product-name-detail"
                        >{{ splitName(card.product.name).detail }}</span
                      >
                    </h3>
                    <p v-if="isOwned(card.product.id)" class="product-owned-tag">Owned</p>
                  </div>
                  <p
                    v-if="CARD_NOTES[card.slug] ?? card.product.description"
                    class="product-description"
                  >
                    {{ CARD_NOTES[card.slug] ?? card.product.description }}
                  </p>
                  <ul v-if="CARD_INCLUDES[card.slug]" class="catalogue-includes">
                    <li v-for="line in CARD_INCLUDES[card.slug]" :key="line">{{ line }}</li>
                  </ul>
                  <p v-if="CARD_FOOTNOTES[card.slug]" class="catalogue-footnote">
                    {{ CARD_FOOTNOTES[card.slug] }}
                  </p>
                  <ProductInfo
                    v-if="PRODUCT_INFO[card.slug]"
                    :info="PRODUCT_INFO[card.slug]!"
                    :name="card.product.name"
                  />
                  <div class="catalogue-actions">
                    <RouterLink
                      v-if="isOwned(card.product.id)"
                      to="/account/owned"
                      class="product-text-link"
                    >
                      View in Your Account<span class="product-text-link-arrow" aria-hidden="true"
                        >&nbsp;&rarr;</span
                      >
                    </RouterLink>
                    <RouterLink
                      v-else-if="user && card.product.content_url"
                      :to="`/publications/${card.product.slug}`"
                      class="button product-item-cta"
                    >
                      Preview &amp; Download
                    </RouterLink>
                    <!-- Its live price is still on the way. -->
                    <template v-else-if="priceLoading(card.product)">
                      <p class="product-price" aria-label="Loading price">
                        <span class="skeleton skeleton-price-figure" />
                        <span class="skeleton skeleton-price-fee" />
                      </p>
                      <span class="skeleton skeleton-button" aria-hidden="true" />
                    </template>
                    <!-- Sold online: the live price, in the same slot and type as
                           "Price on request", and Buy Now straight to Stripe's
                           checkout (sign-up first when signed out; the sign-up
                           page links to log-in with the same return address). -->
                    <template v-else-if="isSelfServe(card.product)">
                      <p class="product-price product-price-live">
                        <template v-if="prices[card.slug]?.list">
                          {{ prices[card.slug]?.list }}
                          <span class="product-price-fee"
                            >+ {{ prices[card.slug]?.feePercent }}% processing fee</span
                          >
                        </template>
                        <template v-else>
                          {{ prices[card.slug]?.total }}
                          <span class="product-price-fee">incl. processing fees</span>
                        </template>
                      </p>
                      <button
                        v-if="user || payFirst"
                        type="button"
                        class="button product-item-cta catalogue-buy"
                        :disabled="buying === card.slug"
                        @click="buyNow(card.product)"
                      >
                        {{ buying === card.slug ? 'Starting checkout…' : 'Buy Now' }}
                      </button>
                      <RouterLink
                        v-else
                        :to="signupToBuy(card.product)"
                        class="button product-item-cta catalogue-buy"
                      >
                        Buy Now
                      </RouterLink>
                    </template>
                    <!-- Not sold online: ticked in the request form below. -->
                    <template v-else>
                      <p class="product-price product-price-request">
                        Price on request
                        <span class="product-price-fee">quoted via email</span>
                      </p>
                      <button
                        type="button"
                        class="button product-item-cta"
                        :aria-label="`Request a price for ${card.product.name}`"
                        @click="requestPrice(card.slug)"
                      >
                        {{ requested.has(card.slug) ? 'In Your Request' : 'Request a Price' }}
                      </button>
                    </template>
                  </div>
                </template>
              </li>
            </ul>
          </section>

          <!-- Row 2: the two bundles. -->
          <section
            id="bundles"
            class="publications-band catalogue-band catalogue-band-bundles"
            aria-labelledby="bundles-title"
          >
            <div class="catalogue-heading">
              <h2 id="bundles-title" class="catalogue-title">Bundles</h2>
              <p class="catalogue-sublabel">The report and data together</p>
            </div>
            <ul
              class="catalogue-grid catalogue-grid-bundles"
              :aria-busy="loading ? 'true' : undefined"
            >
              <li
                v-for="card in bundleCards"
                :id="card.slug"
                :key="card.slug"
                class="catalogue-card catalogue-card-bundle"
              >
                <div v-if="!card.product" class="product-item-skeleton" aria-hidden="true">
                  <span class="skeleton skeleton-line skeleton-line-short" />
                  <span class="skeleton skeleton-name" />
                  <span class="skeleton skeleton-line" />
                  <span class="skeleton skeleton-line" />
                  <span class="skeleton skeleton-line skeleton-line-short" />
                  <span class="skeleton skeleton-price" />
                </div>
                <template v-else>
                  <p
                    class="product-eyebrow"
                    :class="{ 'product-eyebrow-exclusive': card.slug === MATRIX_SLUG }"
                  >
                    {{ tierLine(card.product) }}
                  </p>
                  <div class="product-item-header">
                    <h3 class="product-name">
                      {{ splitName(card.product.name).main }}
                      <span
                        v-if="splitName(card.product.name).tierWord"
                        class="product-name-tier"
                        >{{ splitName(card.product.name).tierWord }}</span
                      >
                      <span
                        v-if="splitName(card.product.name).detail"
                        class="product-name-detail"
                        >{{ splitName(card.product.name).detail }}</span
                      >
                    </h3>
                    <p v-if="isOwned(card.product.id)" class="product-owned-tag">Owned</p>
                  </div>
                  <p
                    v-if="CARD_NOTES[card.slug] ?? card.product.description"
                    class="product-description"
                  >
                    {{ CARD_NOTES[card.slug] ?? card.product.description }}
                  </p>
                  <ul v-if="bundleItems(card.product).length" class="catalogue-includes">
                    <li v-for="item in bundleItems(card.product)" :key="item.id">
                      {{ item.name }}
                    </li>
                  </ul>
                  <div class="catalogue-actions">
                    <RouterLink
                      v-if="isOwned(card.product.id)"
                      to="/account/owned"
                      class="product-text-link"
                    >
                      View in Your Account<span class="product-text-link-arrow" aria-hidden="true"
                        >&nbsp;&rarr;</span
                      >
                    </RouterLink>
                    <RouterLink
                      v-else-if="user && card.product.content_url"
                      :to="`/publications/${card.product.slug}`"
                      class="button product-item-cta"
                    >
                      Preview &amp; Download
                    </RouterLink>
                    <!-- Its live price is still on the way. -->
                    <template v-else-if="priceLoading(card.product)">
                      <p class="product-price" aria-label="Loading price">
                        <span class="skeleton skeleton-price-figure" />
                        <span class="skeleton skeleton-price-fee" />
                      </p>
                      <span class="skeleton skeleton-button" aria-hidden="true" />
                    </template>
                    <!-- Sold online: the live price, in the same slot and type as
                           "Price on request", and Buy Now straight to Stripe's
                           checkout (sign-up first when signed out; the sign-up
                           page links to log-in with the same return address). -->
                    <template v-else-if="isSelfServe(card.product)">
                      <p class="product-price product-price-live">
                        <template v-if="prices[card.slug]?.list">
                          {{ prices[card.slug]?.list }}
                          <span class="product-price-fee"
                            >+ {{ prices[card.slug]?.feePercent }}% processing fee</span
                          >
                        </template>
                        <template v-else>
                          {{ prices[card.slug]?.total }}
                          <span class="product-price-fee">incl. processing fees</span>
                        </template>
                      </p>
                      <button
                        v-if="user || payFirst"
                        type="button"
                        class="button product-item-cta catalogue-buy"
                        :disabled="buying === card.slug"
                        @click="buyNow(card.product)"
                      >
                        {{ buying === card.slug ? 'Starting checkout…' : 'Buy Now' }}
                      </button>
                      <RouterLink
                        v-else
                        :to="signupToBuy(card.product)"
                        class="button product-item-cta catalogue-buy"
                      >
                        Buy Now
                      </RouterLink>
                    </template>
                    <!-- Not sold online: ticked in the request form below. -->
                    <template v-else>
                      <p class="product-price product-price-request">
                        Price on request
                        <span class="product-price-fee">quoted via email</span>
                      </p>
                      <button
                        type="button"
                        class="button product-item-cta"
                        :aria-label="`Request a price for ${card.product.name}`"
                        @click="requestPrice(card.slug)"
                      >
                        {{ requested.has(card.slug) ? 'In Your Request' : 'Request a Price' }}
                      </button>
                    </template>
                  </div>
                </template>
              </li>
            </ul>
          </section>

          <!-- The request form: every item not bought by card is asked
               for here, by email. -->
          <section
            id="request"
            class="publications-band catalogue-band catalogue-band-request"
            aria-labelledby="request-title"
          >
            <!-- Held to a readable width and centred in the band, as one
                 panel on the same paper as the cards. -->
            <div class="request-panel">
              <div class="catalogue-heading">
                <h2 id="request-title" class="catalogue-title">Request a Price</h2>
                <p class="catalogue-sublabel">Quoted by email</p>
              </div>
              <form class="request-form" novalidate @submit.prevent="sendRequest">
                <p class="request-intro">
                  Tick what you'd like priced and we'll reply by email with pricing and next steps.
                  No account needed.
                </p>
                <fieldset class="request-items">
                  <legend class="request-legend">Items</legend>
                  <label v-for="product in requestable" :key="product.slug" class="request-check">
                    <input
                      type="checkbox"
                      :checked="requested.has(product.slug)"
                      @change="
                        toggleRequested(product.slug, ($event.target as HTMLInputElement).checked)
                      "
                    />
                    <span>
                      <span class="request-check-name">{{ product.name }}</span>
                      <span class="request-check-meta">{{
                        isSelfServe(product) ? 'Multiple licenses or invoice' : tierLine(product)
                      }}</span>
                    </span>
                  </label>
                  <label id="custom-work" class="request-check">
                    <input
                      type="checkbox"
                      :checked="requested.has(CUSTOM_WORK)"
                      @change="
                        toggleRequested(CUSTOM_WORK, ($event.target as HTMLInputElement).checked)
                      "
                    />
                    <span>
                      <span class="request-check-name">Custom work</span>
                      <span class="request-check-meta"
                        >Specific country time series and remittance corridors, expert
                        consultations, advance access up to 72 hours before public release, country
                        and corridor studies, Global Finance Factsheets, projections and policy
                        briefs.</span
                      >
                    </span>
                  </label>
                </fieldset>
                <label v-if="NEXT_EDITION" class="request-check request-check-edition">
                  <input v-model="wantsNextEdition" type="checkbox" />
                  <span>
                    <span class="request-check-name"
                      >Add the {{ NEXT_EDITION.label }} edition (pre-order)</span
                    >
                    <span class="request-check-meta"
                      >Delivered on release. Professional items save
                      {{ SUBSCRIPTION_DISCOUNT_PERCENT }}% on the {{ NEXT_EDITION.label }} edition
                      when taken with December 2026; Enterprise editions are quoted on
                      request.</span
                    >
                  </span>
                </label>
                <div class="request-fields">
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
                    <input
                      v-model="form.organization"
                      type="text"
                      required
                      autocomplete="organization"
                    />
                  </label>
                  <label>
                    Country
                    <CountryInput v-model="form.country" required />
                  </label>
                  <label v-if="hasEnterpriseRequest">
                    Named users (up to 10)
                    <input
                      v-model="form.users"
                      type="number"
                      min="1"
                      max="10"
                      inputmode="numeric"
                    />
                  </label>
                </div>
                <label class="request-notes">
                  Anything else (optional)
                  <textarea v-model="form.notes" rows="3" />
                </label>
                <p v-if="requestError" class="form-error" role="alert">{{ requestError }}</p>
                <!-- The hint on the left, the button on the right, like a card's
                   foot. -->
                <div class="request-submit">
                  <p class="request-hint">
                    Opens your email app with the request filled in, addressed to
                    {{ CONTACT_EMAIL }}.
                  </p>
                  <button type="submit" class="button product-cta">Send Request</button>
                </div>
                <p v-if="requestOpened" class="checkout-notice" role="status">
                  Once you've sent the email, we'll reply with next steps. If your email app didn't
                  open, write to <a :href="requestMailto">{{ CONTACT_EMAIL }}</a
                  >.
                </p>
              </form>
            </div>
          </section>

          <!-- The free Open Access report, at the foot of the page, while the
               site offers it (SHOW_OPEN_ACCESS in lib/openAccess.ts). -->
          <section
            v-if="SHOW_OPEN_ACCESS"
            id="open-access"
            class="publications-band catalogue-band catalogue-band-open"
            aria-labelledby="open-access-title"
          >
            <div class="catalogue-heading">
              <h2 id="open-access-title" class="catalogue-title">Open Access</h2>
              <p class="catalogue-sublabel">Free for everyone &middot; December 2026 edition</p>
            </div>
            <div class="open-access">
              <figure class="open-access-image">
                <img
                  v-lightbox="OPEN_ACCESS_IMAGE.alt"
                  :src="OPEN_ACCESS_IMAGE.src"
                  :alt="OPEN_ACCESS_IMAGE.alt"
                  loading="lazy"
                />
              </figure>
              <div class="open-access-body">
                <div class="product-item-header">
                  <h3 class="product-name">
                    {{ openAccess?.name ?? 'Global Remittances Report' }}
                  </h3>
                  <p class="product-open-access-tag">Open access &middot; Free, shorter version</p>
                </div>
                <p class="product-description">{{ OPEN_ACCESS_NOTE }}</p>
                <a
                  :href="OPEN_ACCESS_REPORT_PDF"
                  target="_blank"
                  rel="noopener"
                  class="button product-cta"
                >
                  Download the Report
                </a>
                <div v-if="!user" class="product-signup-note">
                  <p>Sign up if you would like to receive future free reports or newsletters.</p>
                  <RouterLink
                    :to="{ path: '/signup', query: { redirect: '/publications' } }"
                    class="product-text-link"
                  >
                    Sign Up<span class="product-text-link-arrow" aria-hidden="true"
                      >&nbsp;&rarr;</span
                    >
                  </RouterLink>
                </div>
              </div>
            </div>
          </section>

          <div class="publications-band publications-notes">
            <div class="publications-smallprint">
              <p v-if="SHOW_OPEN_ACCESS">
                Open Access: citation required when quoting from the report or data.
              </p>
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
        </template>
      </div>
    </section>
  </main>
</template>

<style scoped>
/* A row of links under the intro, each jumping to its part of the page. */
.jump-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 2.75rem;
  margin: 2rem 0 0;
}

.jump-link {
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

.jump-link:hover,
.jump-link:focus-visible {
  color: var(--color-indigo);
}

@media (max-width: 760px) {
  .jump-links {
    flex-wrap: nowrap;
    gap: 1.5rem;
  }

  .jump-link {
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

/* Every band (the header, each row of cards, the form, Open Access and
   the notes) spans the page with one padding, its colour full width. */
.publications-band {
  /* One padding for every side of a band (--band-pad); on screens wide
     enough, the sides grow past it to hold the content to a centred
     84rem column. */
  --band-pad: clamp(2rem, 4.5vw, 4.5rem);
  --page-pad: clamp(3rem, 6vw, 6rem);
  --page-left: clamp(2.5rem, 5vw, 5rem);
  --board-inset: max(var(--band-pad), (100vw - 84rem) / 2);
  width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  padding: 0 var(--board-inset);
}

/* Coming back from sign-up with a purchase to finish: only this, centred,
   until Stripe's page opens. */
.checkout-starting {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  min-height: 60vh;
  padding: 4rem 1.5rem;
  text-align: center;
}

.checkout-starting-title {
  margin: 0;
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: clamp(1.6rem, 3vw, 2.2rem);
}

.checkout-starting-note {
  max-width: 28rem;
  margin: 0;
  color: var(--color-moss);
}

.checkout-starting-spinner {
  width: 1.6rem;
  height: 1.6rem;
  border: 2px solid var(--rule);
  border-top-color: var(--color-terracotta);
  border-radius: 50%;
  animation: checkout-starting-spin 0.8s linear infinite;
}

@keyframes checkout-starting-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .checkout-starting-spinner {
    animation: none;
  }
}

/* Lined up with the page text below; the head's own top space follows. */
.publications-notices {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-top: 1.5rem;
}

.publications-notices > * {
  margin: 0;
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

/* The rows of cards, the form and Open Access: bands one after another,
   each a step of the banner tone so the page reads as separate parts. */
.catalogue-band {
  padding-top: clamp(2.5rem, 5vw, 4rem);
  padding-bottom: clamp(2.5rem, 5vw, 4rem);
  border-top: 1px solid var(--rule);
  scroll-margin-top: 1rem;
}

.catalogue-band-products,
.catalogue-band-request {
  background: var(--band-1);
}

.catalogue-band-bundles {
  background: var(--band-2);
}

.catalogue-band-open {
  background: var(--color-paper);
}

/* The band's name and a short line beside it. */
.catalogue-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.9rem;
  margin: 0 0 1.75rem;
}

.catalogue-title {
  margin: 0;
  font-size: 1.4rem;
}

.catalogue-title::after {
  display: none;
}

.catalogue-sublabel {
  margin: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.7rem;
}

/* Three products across, then two bundles; one per row on narrow
   screens. */
.catalogue-grid {
  display: grid;
  gap: 1.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.catalogue-grid-products {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.catalogue-grid-bundles {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

/* Three across while each card has room for its name and user line on
   a line or two; below that, one column, held to a card's readable
   width and centred (two across would leave the third card alone on
   its row). The bundles follow, so both rows keep one card width. */
@media (max-width: 1100px) {
  .catalogue-grid-products,
  .catalogue-grid-bundles {
    grid-template-columns: minmax(0, 40rem);
    justify-content: center;
  }
  /* The row's heading lines up with its centred cards. */
  .catalogue-band-products .catalogue-heading,
  .catalogue-band-bundles .catalogue-heading {
    max-width: 40rem;
    margin-inline: auto;
  }
}

/* A card on the band's colour: the page's paper, a fine rule, and its
   price and button at the foot so they line up across a row. */
.catalogue-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  padding: 1.5rem;
  border: 1px solid var(--rule);
  border-top: 2px solid var(--rule-strong);
  background: var(--color-paper);
  scroll-margin-top: 1rem;
}

/* The flagship, the Pro report: an accent border all the way round, on
   the same paper as its neighbours, so it leads the row without looking
   like a different kind of card. */
.catalogue-card-flagship {
  border-color: var(--color-terracotta);
}

.product-item-skeleton {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.catalogue-footnote {
  margin: 0;
  color: var(--color-moss);
  font-size: 0.85rem;
  line-height: 1.5;
}

/* What a bundle includes, one item a line. */
.catalogue-includes {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin: 0.5rem 0 0.25rem;
  padding: 0;
  list-style: none;
}

/* A check before each line, in the accent. */
.catalogue-includes li {
  position: relative;
  margin: 0;
  padding-left: 1.5rem;
  color: var(--color-text-soft);
  font-size: 0.92rem;
  line-height: 1.45;
}

.catalogue-includes li::before {
  content: '';
  position: absolute;
  top: 0.3em;
  left: 0.15rem;
  width: 0.35rem;
  height: 0.65rem;
  border: solid var(--color-terracotta);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

/* The card's foot, pinned to the bottom so every card in a row ends
   level: the price (or "Price on request") centred and large, then the
   button across the card's full width. */
.catalogue-actions {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.9rem;
  margin-top: auto;
  padding-top: 1.25rem;
  border-top: 1px solid var(--rule-soft);
  text-align: center;
}

/* Every card's price slot is built the same - one price line, one
   sub-line, same type and size whether it's a figure or "Price on
   request" - and neither line wraps, so the feet of a row line up at
   every width. */
.catalogue-actions .product-price,
.catalogue-actions .product-price-live,
.catalogue-actions .product-price-request {
  align-items: center;
  gap: 0.3rem;
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: 1.4rem;
  line-height: 1.15;
  white-space: nowrap;
}

.catalogue-actions .product-price-fee {
  white-space: nowrap;
}

.catalogue-actions .product-cta,
.catalogue-actions .product-item-cta,
.catalogue-actions .skeleton-button {
  width: 100%;
  min-width: 0;
  text-align: center;
}

.catalogue-actions .product-text-link {
  align-self: center;
}

.catalogue-actions .skeleton {
  align-self: center;
}

.catalogue-actions .product-price {
  padding-left: 0;
  border-left: none;
}

.catalogue-actions .product-cta,
.catalogue-actions .product-item-cta,
.catalogue-actions .product-text-link {
  margin-top: 0;
}

/* Buy Now: the same size and shape as Request a Price, filled in the
   accent as the one item bought on the spot. */
.catalogue-buy {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
}

.catalogue-buy:hover,
.catalogue-buy:focus-visible {
  border-color: var(--color-terracotta-deep);
  background: var(--color-terracotta-deep);
  color: var(--color-on-accent);
}

button.catalogue-buy {
  cursor: pointer;
}

/* The request form, held to a readable width. */
.request-panel {
  max-width: 56rem;
  margin-inline: auto;
}

.request-form {
  padding: clamp(1.25rem, 3vw, 2rem);
  border: 1px solid var(--rule);
  border-top: 2px solid var(--rule-strong);
  background: var(--color-paper);
}

/* Send Request at the form's foot, right, with its hint beside it. */
.request-submit {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  padding-top: 1rem;
  border-top: 1px solid var(--rule-soft);
}

.request-submit .product-cta {
  margin-top: 0;
}

.request-submit .request-hint {
  flex: 1 1 18rem;
  margin: 0;
}

.request-intro {
  margin: 0 0 1.25rem;
  color: var(--color-text-soft);
  line-height: 1.55;
}

.request-items {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: 0.75rem 1.5rem;
  margin: 0 0 1rem;
  padding: 0;
  border: 0;
}

.request-legend {
  margin-bottom: 0.75rem;
  padding: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.request-check {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  cursor: pointer;
}

/* The site's own checkbox, drawn on the real input (so the keyboard,
   screen readers and the form all work as normal): a square in the
   site's rule colour, filled in the accent with a tick when ticked. */
.request-check input {
  appearance: none;
  display: grid;
  place-content: center;
  flex-shrink: 0;
  width: 1.1rem;
  height: 1.1rem;
  margin: 0.15rem 0 0;
  border: 1px solid color-mix(in srgb, var(--color-moss) 60%, var(--color-paper));
  border-radius: 0;
  background: var(--color-paper);
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.request-check input::before {
  content: '';
  width: 0.3rem;
  height: 0.6rem;
  margin-top: -0.12rem;
  border: solid var(--color-on-accent);
  border-width: 0 2px 2px 0;
  transform: rotate(45deg) scale(0);
  transition: transform 0.12s ease;
}

.request-check input:checked {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
}

.request-check input:checked::before {
  transform: rotate(45deg) scale(1);
}

.request-check:hover input:not(:checked) {
  border-color: var(--color-terracotta);
}

.request-check input:focus-visible {
  outline: 2px solid var(--color-terracotta);
  outline-offset: 2px;
}

.request-check > span {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.request-check-name {
  font-weight: 700;
}

.request-check-meta {
  color: var(--color-moss);
  font-size: 0.82rem;
  line-height: 1.45;
}

/* The upcoming edition, set apart from the items it applies to. */
.request-check-edition {
  margin: 0 0 1.5rem;
  padding: 0.85rem 1rem;
  border: 1px solid var(--rule);
  background: var(--color-paper);
}

#custom-work {
  grid-column: 1 / -1;
  scroll-margin-top: 1rem;
}

/* Name and email, then organization and country: two by two, one
   column on phones. */
.request-fields {
  /* The country picker's field takes the same tint as the others. */
  --field-bg: color-mix(in srgb, var(--color-ink) 3%, var(--color-paper));
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem 1.25rem;
}

/* Labels and fields as on the sign-up page: a moss label over a square
   field with a fine rule, the accent ring on focus. The field sits a
   shade darker than the panel's paper so it reads as a place to type. */
.request-fields label,
.request-notes {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  color: var(--color-moss);
  font-size: 0.9rem;
}

.request-fields input,
.request-notes textarea {
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--rule);
  border-radius: 0;
  background: color-mix(in srgb, var(--color-ink) 3%, var(--color-paper));
  color: var(--color-ink);
  font: inherit;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.request-fields input:hover,
.request-notes textarea:hover {
  border-color: var(--rule-strong);
}

.request-fields input:focus-visible,
.request-notes textarea:focus-visible {
  border-color: var(--color-terracotta);
  background: var(--color-paper);
  outline: none;
  box-shadow: 0 0 0 1px var(--color-terracotta);
}

.request-notes textarea {
  min-height: 6rem;
  resize: vertical;
}

.request-notes {
  margin: 0.75rem 0 1rem;
}

.request-hint {
  margin: 0.6rem 0 0;
  color: var(--color-moss);
  font-size: 0.85rem;
}

/* Open Access: the cover beside its text. */
.open-access {
  display: grid;
  grid-template-columns: minmax(9rem, 14rem) minmax(0, 1fr);
  gap: 2rem;
  align-items: start;
  max-width: 60rem;
}

.open-access-image {
  margin: 0;
}

.open-access-image img {
  display: block;
  width: 100%;
  height: auto;
  border: 1px solid var(--rule);
  box-shadow: 0 6px 18px color-mix(in srgb, var(--color-ink) 8%, transparent);
}

.open-access-body {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.open-access-body .product-cta {
  margin-top: 0.5rem;
}

@media (max-width: 640px) {
  .open-access {
    grid-template-columns: 5.5rem minmax(0, 1fr);
    gap: 1.25rem;
  }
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

/* Not sold online: the same slot as a price, but quieter. */
.product-price-request {
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: 1.05rem;
}

/* The one loud action on a card: Buy Now, Send Request, Download. */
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

/* Per-item actions (Preview & download) - plain .button (paper/indigo,
   brass border, content-width) rather than product-cta's solid
   terracotta fill, so they read as smaller, quieter choices than the
   column's bundle. */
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
  .publications-band {
    --band-pad: 1.5rem;
  }

  .catalogue-card {
    padding: 1.25rem;
  }

  /* On a phone the form's foot stacks: Send Request across the full
     width, its hint under it. */
  .request-submit {
    flex-direction: column;
    align-items: stretch;
  }

  .request-form .product-cta,
  .open-access-body .product-cta {
    width: 100%;
    min-width: 0;
    text-align: center;
  }

  .request-submit .request-hint {
    flex: none;
    order: 1;
  }

  .request-fields {
    grid-template-columns: minmax(0, 1fr);
  }

  /* The jump links spread across the width, on one line. */
  .jump-links {
    justify-content: space-between;
    gap: 1rem;
  }
}

/* The narrowest phones: tighter link type so all four fit. */
@media (max-width: 380px) {
  .jump-links {
    gap: 0.6rem;
  }

  .jump-link {
    font-size: 0.62rem;
    letter-spacing: 0.03em;
  }
}
</style>
