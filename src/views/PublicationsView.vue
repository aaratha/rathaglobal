<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { SUBSCRIPTION_DISCOUNT_PERCENT, TIERS, type Tier } from '../lib/tiers'
import { fetchLivePrice, type LivePrice } from '../lib/livePrices'
import { goToCheckout } from '../lib/checkoutRedirect'
import { useCart } from '../composables/useCart'
import ProductInfo from '../components/product-info.vue'
import { PRODUCT_INFO } from '../content/productInfo'

const CONTACT_EMAIL = 'contact@rathaglobal.com'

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

// The page is one list of what's on offer, in this order: the report,
// the two datasets, the two bundles, then the subscription and custom
// work (which aren't catalogue products, so they're written out in the
// template). Each entry here is a product in the Supabase catalogue
// (products.slug); its wording lives here, and whether it has a price and
// can be bought by card comes live from the catalogue and Stripe. No
// prices here, ever: this repository is public.
interface Listing {
  slug: string
  title: string
  // A short label after the title, in the accent colour.
  tag?: string
  // Small caps under the title: the catalogue name where the title
  // differs from it (it's the name the cart and receipts use), who it's
  // for, the file type.
  meta: string
  description: string
  includes?: string[]
  note?: string
  // Beside "Price on request" when the item isn't sold online.
  requestNote?: string
}

const LISTINGS: Listing[] = [
  {
    slug: 'grr-report',
    title: 'Global Remittances Report Pro',
    tag: 'GRR Pro',
    meta: 'December 2026 edition · 1 named user · PDF',
    description:
      'The full December 2026 report, with 2026 estimates and a 2027 forecast: global and regional trends, country outlooks, risks and vulnerabilities, "conduit effects," parallel-market premiums, diaspora savings, potential issuers of diaspora bonds, and inward and outward remittances for the 10 largest recipients and senders.',
    note: 'Your copy carries your name and license number on every page.',
  },
  {
    slug: 'country-time-series',
    // \u2060 (word joiner) keeps "2000–2026e" on one line.
    title: 'Cross-Country Data, 2000–\u20602026e',
    meta: 'Country Time Series Pro · 218 economies · 1 named user · CSV',
    description:
      'Annual inward and outward remittances for 218 economies from 2000 to 2025, with 2026 estimates and remittances as a share of GDP.',
  },
  {
    slug: 'bilateral-remittance-matrix',
    title: 'Bilateral Remittance Matrix',
    meta: '9,369 corridors · Enterprise plan only',
    description:
      'Estimated 2026 remittance flows in 9,369 sender-to-recipient corridors among 218 economies: the bilateral detail behind the country totals.',
    note: 'Comes only with the Enterprise plan.',
    requestNote: 'with the Enterprise plan',
  },
  {
    slug: 'professional-bundle',
    title: 'Pro Bundle',
    meta: 'Professional Bundle · 1 named user',
    description: 'The report and the cross-country data together.',
    includes: ['Global Remittances Report Pro', 'Cross-country data, 2000–2026e'],
  },
  {
    slug: 'enterprise-bundle',
    title: 'Enterprise Bundle',
    meta: 'Up to 10 named users',
    description: 'The report, the cross-country data with the forecast, and the bilateral matrix.',
    includes: [
      'Global Remittances Report Pro, for every named user',
      'Cross-country data, 2000–2026e, with the 2027 forecast (2027f)',
      'Bilateral Remittance Matrix, 9,369 corridors',
    ],
  },
]

// In the catalogue but not given a row of their own: the free report is
// no longer offered here, and the Enterprise time series (the
// cross-country data with the 2027 forecast) comes only as part of the
// Enterprise Bundle.
const NOT_LISTED = ['open-access-report', 'country-time-series-enterprise']

// Links under the intro that jump to a part of the list.
const JUMP_LINKS = [
  { label: 'Report', anchor: 'grr-report' },
  { label: 'Data', anchor: 'country-time-series' },
  { label: 'Bundles', anchor: 'professional-bundle' },
  { label: 'Subscription', anchor: 'subscription' },
  { label: 'Custom Work', anchor: 'custom-work' },
]

// Links from before the page was one list (/publications#professional in
// a news release, the launch recording page) land on the matching row.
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

const route = useRoute()
const router = useRouter()
const { user, ready, ensureProfileLoaded, isProfileComplete } = useAuth()
const products = ref<Product[]>([])
const ownedIds = ref<Set<string>>(new Set())
// Keyed by slug - fetched live from Stripe for self-serve items only (see
// lib/livePrices.ts).
const prices = ref<Record<string, LivePrice>>({})

// Anything without a price is requested: "Request Price" puts it in the
// cart and opens the cart's request form, which sends us the list (the
// request-price Edge Function). The subscription and custom work go the
// same way (lib/requestTopics.ts). An item with a price is bought straight
// from its row (Buy Now), not through the cart.
const cart = useCart()

function requestPrice(slug: string) {
  cart.add(slug)
  router.push('/cart')
}

// loading: the product list (the rows show at once, with loading boxes
// where the prices and buttons will be). pricesLoading: the live Stripe
// prices, which come after and only fill in the price rows.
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

// ?add=<slug> puts an item in the cart on arrival, for links from
// elsewhere. Nothing happens if it's already in the cart, isn't listed
// here, or the visitor already owns it (they get a note instead). Read
// once and stripped like ?buy=.
const pendingAddSlug = typeof route.query.add === 'string' ? route.query.add : null

function buyReturnPath(slug: string) {
  return `/publications?buy=${encodeURIComponent(slug)}`
}

const buyNotice = ref('')

onMounted(async () => {
  const hash = HASH_ALIASES[route.hash] ?? route.hash
  if (route.query.checkout || route.query.buy || route.query.add || hash !== route.hash) {
    const rest = { ...route.query }
    delete rest.checkout
    delete rest.buy
    delete rest.add
    // Keeps the hash (#grr-report etc.), so the router scrolls to that row.
    router.replace({ query: rest, hash })
  }

  // Not behind requiresAuth, so the router guard hasn't waited for the
  // session: someone arriving from a magic link or Google sign-in would
  // otherwise look signed out for a moment, lose their ?buy= and see no
  // Owned tags.
  await ready

  // The list and what this visitor owns, at once.
  const [productsResult, ownedResult] = await Promise.all([
    supabase
      .from('products')
      .select('id, slug, name, description, content_url, tier, stripe_price_id')
      // Unlisted products (private custom bundles, see schema.sql) stay off
      // the public list.
      .eq('listed', true)
      .order('name'),
    user.value
      ? supabase.from('purchases').select('product_id').eq('user_id', user.value.id)
      : Promise.resolve({ data: [] as { product_id: string }[] }),
  ])

  if (productsResult.error) {
    error.value = productsResult.error.message
  } else {
    products.value = productsResult.data ?? []
  }
  ownedIds.value = new Set((ownedResult.data ?? []).map((row) => row.product_id))

  if (pendingAddSlug) {
    const product = products.value.find((p) => p.slug === pendingAddSlug)
    if (product && isOwned(product.id)) {
      buyNotice.value = `You already own ${product.name}.`
    } else if (product && product.tier !== 'open' && !cart.has(product.slug)) {
      cart.add(product.slug)
    }
  }

  // The rows can show their buttons now; prices fill in as they arrive.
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

// Its price shows a loading box until the prices are in.
function priceLoading(product: Product) {
  return pricesLoading.value && awaitsPrice(product)
}

// An item can be bought by card exactly when the product-price Edge
// Function returns a price for it - which it only does for slugs in the
// SELF_SERVE_SLUGS Edge Function secret (shared with
// create-checkout-session). That secret is the one on/off switch; an item
// it leaves out shows "Price on request" and is requested from the cart.
function isSelfServe(product: Pick<Product, 'slug'>) {
  return Boolean(prices.value[product.slug])
}

const hasSelfServe = computed(() => Object.keys(prices.value).length > 0)

// Pay-first checkout: a signed-out visitor's Buy Now goes straight to
// Stripe, which asks for their email and the name for the license; the
// account is made from that once they've paid. On only when the
// GUEST_CHECKOUT Edge Function secret is (product-price passes it on with
// the price); otherwise Buy Now goes to sign-up first, as before.
function paysFirst(product: Pick<Product, 'slug'>) {
  return Boolean(prices.value[product.slug]?.guestCheckout)
}

const anyPaysFirst = computed(() => Object.values(prices.value).some((p) => p.guestCheckout))

function isOwned(productId: string) {
  return ownedIds.value.has(productId)
}

// Signed out and not pay-first (see paysFirst), Buy Now goes to sign-up
// first, with the purchase as the return address (see pendingBuySlug);
// someone who already has an account takes the Log In link instead.
function signupToBuy(product: Pick<Product, 'slug'>) {
  return { path: '/signup', query: { redirect: buyReturnPath(product.slug) } }
}

function loginToBuy(product: Pick<Product, 'slug'>) {
  return { path: '/login', query: { redirect: buyReturnPath(product.slug) } }
}

// Redirects to Stripe-hosted Checkout - the actual purchases row only
// ever gets created by stripe-webhook once Stripe confirms payment, never
// by this function or by the redirect back. Stripe then returns the buyer
// to /checkout/success, which waits for that row (CheckoutSuccessView).
//
// The download is personalized to the buyer's full name, so anyone signed
// in with an incomplete profile is sent to fill it in first and brought
// back here. create-checkout-session refuses them too, as a backstop.
// Someone who isn't signed in (pay-first) gives the name on Stripe's page.
async function buyNow(product: Product) {
  buyError.value = ''
  if (user.value) {
    await ensureProfileLoaded()
    if (!isProfileComplete()) {
      router.push({ path: '/complete-profile', query: { redirect: buyReturnPath(product.slug) } })
      return
    }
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
    // Pay-first was switched off since the page loaded: sign up first.
    if (
      !user.value &&
      invokeError instanceof FunctionsHttpError &&
      invokeError.context.status === 401
    ) {
      router.push(signupToBuy(product))
      return
    }
    buyError.value =
      body?.error || `We couldn't start checkout. Please try again, or email ${CONTACT_EMAIL}.`
    return
  }
  goToCheckout(data.url)
}

interface Row extends Listing {
  // null until the catalogue has loaded.
  product: Product | null
}

// The listings, each with its catalogue product. While the catalogue is
// loading every listing shows (so the page doesn't jump); after that, one
// the catalogue doesn't have drops out. A catalogue item this page has no
// wording for still gets a row, from its own name and description, rather
// than silently going missing.
const rows = computed<Row[]>(() => {
  const bySlug = new Map(products.value.map((p) => [p.slug, p]))
  const listed = LISTINGS.flatMap((listing) => {
    const product = bySlug.get(listing.slug) ?? null
    return loading.value || product ? [{ ...listing, product }] : []
  })
  const known = new Set([...LISTINGS.map((l) => l.slug), ...NOT_LISTED])
  const others = products.value
    .filter((p) => p.tier !== 'open' && !known.has(p.slug))
    .map((p) => {
      const tier = TIERS.find((t) => t.tier === (p.tier ?? 'professional'))
      return {
        slug: p.slug,
        title: p.name,
        meta: tier ? `${tier.label} · ${tier.users}` : '',
        description: p.description ?? '',
        product: p,
      }
    })
  return [...listed, ...others]
})

const reduceMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function goTo(anchor: string) {
  const el = document.getElementById(anchor)
  if (!el) return
  window.history.replaceState(window.history.state, '', `#${anchor}`)
  el.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'start' })
}

// The auto-started checkout (?buy=) happens with the page at its top, so
// say what's going on there rather than only on the row's button.
const buyingName = computed(() => {
  if (!buying.value) return ''
  return rows.value.find((r) => r.slug === buying.value)?.title ?? ''
})

// An older link followed while already on this page (the mount above
// handles arriving with one).
watch(
  () => route.hash,
  (hash) => {
    const alias = HASH_ALIASES[hash]
    if (alias) router.replace({ query: route.query, hash: alias })
  },
)

onMounted(async () => {
  // A row linked by its hash on a first visit: the router's own scroll can
  // run before the list is in the page.
  await nextTick()
  const hash = HASH_ALIASES[route.hash] ?? route.hash
  if (hash.length > 1) {
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' })
  }
})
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
              <!-- Quick links under the intro, each jumping to its part
                   of the product list. -->
              <nav v-if="!error" class="jump-links" aria-label="Products">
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
                  An item with a price can be bought online by card<template v-if="!anyPaysFirst"
                    >, with a free account</template
                  >. For anything else, request a price
                </template>
                <template v-else>Request a price for any item</template>
                and we'll reply by email. Downloads are personalized to your name and license.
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
        <p v-if="buying" class="checkout-notice" role="status">
          Taking you to secure checkout<template v-if="buyingName"> for {{ buyingName }}</template
          >…
        </p>
        <p v-if="buyError" class="form-error" role="alert">{{ buyError }}</p>

        <p v-if="error" class="form-error" role="alert">{{ error }}</p>
        <template v-else>
          <div id="products" class="publications-band catalogue-band">
            <div class="catalogue-heading">
              <h2 class="catalogue-title">Products</h2>
              <p class="catalogue-sublabel">December 2026 edition</p>
            </div>

            <ol class="catalogue" :aria-busy="loading ? 'true' : undefined">
              <li v-for="row in rows" :id="row.slug" :key="row.slug" class="catalogue-row">
                <div class="catalogue-info">
                  <h3 class="catalogue-name">
                    {{ row.title }}
                    <span v-if="row.tag" class="catalogue-tag">{{ row.tag }}</span>
                  </h3>
                  <p v-if="row.meta" class="catalogue-meta">{{ row.meta }}</p>
                  <p v-if="row.description" class="catalogue-description">{{ row.description }}</p>
                  <ul v-if="row.includes" class="catalogue-includes">
                    <li v-for="item in row.includes" :key="item">{{ item }}</li>
                  </ul>
                  <p v-if="row.note" class="catalogue-note">{{ row.note }}</p>
                  <ProductInfo
                    v-if="PRODUCT_INFO[row.slug]"
                    :info="PRODUCT_INFO[row.slug]!"
                    :name="row.product?.name ?? row.title"
                  />
                </div>

                <div class="catalogue-buy">
                  <!-- Until the catalogue (or this item's live price) arrives:
                       boxes where the price and button will be. -->
                  <template v-if="!row.product || priceLoading(row.product)">
                    <p class="catalogue-price" aria-label="Loading price">
                      <span class="skeleton skeleton-price-figure" />
                      <span class="skeleton skeleton-price-fee" />
                    </p>
                    <span class="skeleton skeleton-button" aria-hidden="true" />
                  </template>
                  <template v-else-if="isOwned(row.product.id)">
                    <p class="catalogue-owned">Owned</p>
                    <RouterLink to="/account/owned" class="button catalogue-button">
                      Open in Your Products
                    </RouterLink>
                  </template>
                  <RouterLink
                    v-else-if="user && row.product.content_url"
                    :to="`/publications/${row.product.slug}`"
                    class="button catalogue-button"
                  >
                    Preview &amp; Download
                  </RouterLink>
                  <!-- Sold online: the live price, and Buy Now straight to
                       Stripe's checkout. -->
                  <template v-else-if="isSelfServe(row.product)">
                    <p class="catalogue-price">
                      <template v-if="prices[row.slug]?.list">
                        {{ prices[row.slug]?.list }}
                        <span class="catalogue-price-fee"
                          >+ {{ prices[row.slug]?.feePercent }}% payment service fee ({{
                            prices[row.slug]?.total
                          }}
                          in all)</span
                        >
                      </template>
                      <template v-else>
                        {{ prices[row.slug]?.total }}
                        <span class="catalogue-price-fee">incl. payment service fees</span>
                      </template>
                    </p>
                    <button
                      v-if="user || paysFirst(row.product)"
                      type="button"
                      class="button catalogue-cta"
                      :disabled="buying === row.slug"
                      @click="buyNow(row.product)"
                    >
                      {{ buying === row.slug ? 'Starting checkout…' : 'Buy Now' }}
                    </button>
                    <RouterLink v-else :to="signupToBuy(row.product)" class="button catalogue-cta">
                      Buy Now
                    </RouterLink>
                    <p v-if="user" class="catalogue-buy-note">
                      Pay by card, then download right away.
                    </p>
                    <p v-else-if="paysFirst(row.product)" class="catalogue-buy-note">
                      Pay by card, then download right away. No account needed: your copy is
                      licensed in the name you give at payment.
                      <RouterLink :to="loginToBuy(row.product)">Have an account? Log in</RouterLink
                      >.
                    </p>
                    <p v-else class="catalogue-buy-note">
                      Pay by card, then download right away. You'll create a free account first, so
                      your copy can be licensed in your name.
                      <RouterLink :to="loginToBuy(row.product)">Have an account? Log in</RouterLink
                      >.
                    </p>
                    <p v-if="buyError && !buying" class="form-error" role="alert">
                      {{ buyError }}
                    </p>
                  </template>
                  <!-- Not sold online: requested, through the cart. -->
                  <template v-else>
                    <p class="catalogue-price catalogue-price-request">
                      Price on request
                      <span class="catalogue-price-fee">{{
                        row.requestNote ?? 'quoted by email'
                      }}</span>
                    </p>
                    <template v-if="cart.has(row.slug)">
                      <RouterLink to="/cart" class="button catalogue-cta">
                        Review &amp; Send Request
                      </RouterLink>
                      <p class="catalogue-buy-note">
                        Added to your request.
                        <button
                          type="button"
                          class="catalogue-remove"
                          :aria-label="`Remove ${row.product.name} from your request`"
                          @click="cart.remove(row.slug)"
                        >
                          Remove
                        </button>
                      </p>
                    </template>
                    <button
                      v-else
                      type="button"
                      class="button catalogue-button"
                      :aria-label="`Request a price for ${row.product.name}`"
                      @click="requestPrice(row.slug)"
                    >
                      Request Price
                    </button>
                  </template>
                </div>
              </li>

              <li id="subscription" class="catalogue-row">
                <div class="catalogue-info">
                  <h3 class="catalogue-name">Subscription</h3>
                  <p class="catalogue-meta">December 2026 and June 2027 editions together</p>
                  <p class="catalogue-description">
                    Take the December 2026 and June 2027 editions together and save
                    {{ SUBSCRIPTION_DISCOUNT_PERCENT }}% on the June 2027 price. The June 2027
                    edition is delivered on its release.
                  </p>
                </div>
                <div class="catalogue-buy">
                  <p class="catalogue-price catalogue-price-request">
                    Save {{ SUBSCRIPTION_DISCOUNT_PERCENT }}%
                    <span class="catalogue-price-fee">on the June 2027 price</span>
                  </p>
                  <template v-if="cart.has('subscription')">
                    <RouterLink to="/cart" class="button catalogue-cta">
                      Review &amp; Send Request
                    </RouterLink>
                    <p class="catalogue-buy-note">
                      Added to your request.
                      <button
                        type="button"
                        class="catalogue-remove"
                        aria-label="Remove the subscription from your request"
                        @click="cart.remove('subscription')"
                      >
                        Remove
                      </button>
                    </p>
                  </template>
                  <button
                    v-else
                    type="button"
                    class="button catalogue-button"
                    @click="requestPrice('subscription')"
                  >
                    Request a Subscription
                  </button>
                </div>
              </li>

              <li id="custom-work" class="catalogue-row">
                <div class="catalogue-info">
                  <h3 class="catalogue-name">Custom Work</h3>
                  <p class="catalogue-description">
                    Specific country time series and remittance corridors, expert consultations,
                    advance access up to 72 hours before public release, country and corridor
                    studies, Global Finance Factsheets, projections and policy briefs.
                  </p>
                </div>
                <div class="catalogue-buy">
                  <p class="catalogue-price catalogue-price-request">
                    Price on request
                    <span class="catalogue-price-fee">quoted by email</span>
                  </p>
                  <template v-if="cart.has('custom-work')">
                    <RouterLink to="/cart" class="button catalogue-cta">
                      Review &amp; Send Request
                    </RouterLink>
                    <p class="catalogue-buy-note">
                      Added to your request.
                      <button
                        type="button"
                        class="catalogue-remove"
                        aria-label="Remove custom work from your request"
                        @click="cart.remove('custom-work')"
                      >
                        Remove
                      </button>
                    </p>
                  </template>
                  <button
                    v-else
                    type="button"
                    class="button catalogue-button"
                    @click="requestPrice('custom-work')"
                  >
                    Ask About Custom Work
                  </button>
                </div>
              </li>
            </ol>
          </div>

          <div class="publications-band publications-notes">
            <div class="publications-smallprint">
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
/* A row of links under the intro, each jumping to its part of the list. */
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
  border-bottom-color: var(--color-terracotta);
  color: var(--color-indigo);
}

@media (max-width: 760px) {
  .jump-links {
    gap: 0.35rem 1.5rem;
  }

  .jump-link {
    font-size: 0.72rem;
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

/* The header, the product list and the small print each span the page as
   a band, their colour full width and their content sharing one inset. */
.publications-band {
  /* One padding for every side of a band (--band-pad); on screens wide
     enough, the sides grow past it to hold the content to a centred
     84rem column. */
  --band-pad: clamp(2rem, 4.5vw, 4.5rem);
  --board-inset: max(var(--band-pad), (100vw - 84rem) / 2);
  width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  padding: 0 var(--board-inset);
}

.publications-head {
  padding-top: 2.5rem;
  padding-bottom: 3.5rem;
}

/* Small bold caps, like the home banner's kicker. */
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

@media (max-width: 760px) {
  .publications-band {
    --band-pad: 2rem;
  }
}

/* Phones: just the edition in the eyebrow so it stays on one line. */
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

/* Small bold caps. */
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

/* Loading boxes, where prices and buttons will be. */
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

.skeleton-price-figure {
  width: 5.5rem;
  height: 1.6rem;
}

.skeleton-price-fee {
  width: 9rem;
  height: 0.7rem;
}

.skeleton-button {
  width: 100%;
  height: 2.75rem;
}

@media (prefers-reduced-motion: reduce) {
  .skeleton {
    animation: none;
  }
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

/* The product list: one band a step darker than the page, each product a
   row with what it is on the left and its price and one action on the
   right. */
.catalogue-band {
  padding-top: var(--band-pad);
  padding-bottom: var(--band-pad);
  border-top: 1px solid var(--rule);
  background: var(--band-1);
}

.catalogue-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.9rem;
  margin-bottom: 1.5rem;
}

.catalogue-title {
  display: block;
  margin: 0;
  padding: 0;
  font-size: 1.4rem;
}

.catalogue-title::after {
  display: none;
}

.catalogue-sublabel {
  margin: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.catalogue {
  margin: 0;
  padding: 0;
  list-style: none;
}

.catalogue-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 17rem);
  gap: 1.5rem 4rem;
  margin: 0;
  padding: 2rem 0;
  border-top: 1px solid color-mix(in srgb, var(--color-ink) 18%, transparent);
  /* A link to a row (#grr-report) lands with a little air above it. */
  scroll-margin-top: 1rem;
}

/* The report, the one item most visitors come for, under the accent rule. */
.catalogue-row:first-child {
  border-top: 2px solid var(--color-terracotta);
}

.catalogue-row:last-child {
  padding-bottom: 0;
}

.catalogue-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  max-width: 46rem;
}

.catalogue-name {
  margin: 0;
  font-size: 1.3rem;
  line-height: 1.3;
}

.catalogue-name::after {
  display: none;
}

/* A short label on the name in narrow capitals (Barlow Condensed). */
.catalogue-tag {
  margin-left: 0.35rem;
  color: var(--color-terracotta);
  font-family: 'Barlow Condensed', 'Arial Narrow', 'Helvetica Neue', sans-serif;
  font-size: 0.9em;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
}

.catalogue-meta {
  margin: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  line-height: 1.5;
  text-transform: uppercase;
}

.catalogue-description {
  margin: 0;
  color: var(--color-text-soft);
  font-size: 0.96rem;
  line-height: 1.6;
}

.catalogue-includes {
  margin: 0;
  padding-left: 1.15rem;
  list-style: disc;
  color: var(--color-text-soft);
  font-size: 0.94rem;
  line-height: 1.6;
}

.catalogue-includes li {
  margin: 0;
}

.catalogue-note {
  margin: 0;
  color: var(--color-moss);
  font-size: 0.86rem;
  line-height: 1.5;
}

/* The price, then the row's one action, then a line on what happens. */
.catalogue-buy {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 0.7rem;
}

/* Fetched live from Stripe (product-price Edge Function), never
   hardcoded here. */
.catalogue-price {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.2rem;
  margin: 0;
  font-size: 1.6rem;
  font-weight: 700;
  line-height: 1.2;
}

/* The fee reads as an add-on, not part of the price: smaller, lighter
   and in brass rather than ink. */
.catalogue-price-fee {
  color: var(--color-brass);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.8rem;
  font-weight: 400;
  letter-spacing: 0.01em;
  line-height: 1.4;
}

/* Not sold online: the same slot as a price, but quieter. */
.catalogue-price-request {
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: 1.1rem;
  font-weight: 400;
}

/* Buy Now, and the way on to the cart once something has been requested:
   the solid button. */
.catalogue-cta {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
}

.catalogue-cta:hover,
.catalogue-cta:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
}

button.catalogue-cta:disabled {
  cursor: default;
  opacity: 0.6;
}

/* Request Price and the email links: the same size, in outline. */
.catalogue-button {
  border-color: var(--color-terracotta);
  background: transparent;
  color: var(--color-terracotta);
  font-weight: 700;
}

.catalogue-button:hover,
.catalogue-button:focus-visible {
  color: var(--color-terracotta-deep);
}

.catalogue-buy-note {
  margin: 0;
  color: var(--color-moss);
  font-size: 0.82rem;
  line-height: 1.5;
}

.catalogue-remove {
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.catalogue-remove:hover,
.catalogue-remove:focus-visible {
  color: var(--color-terracotta);
}

/* Quiet moss-bordered tag, as on the account pages. */
.catalogue-owned {
  align-self: flex-start;
  margin: 0;
  padding: 0.2rem 0.55rem;
  border: 1px solid var(--color-moss);
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.catalogue-buy .form-error {
  margin: 0;
  font-size: 0.85rem;
}

/* Narrower: the price and action under the description, the button
   across the row. */
@media (max-width: 760px) {
  .catalogue-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.1rem;
    padding: 1.75rem 0;
  }
}

/* Under the list: the small print. */
.publications-notes {
  padding-top: calc(var(--band-pad) * 0.6);
  padding-bottom: var(--band-pad);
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

/* Plain inline link with a trailing arrow, same "Read →" convention as
   the site's .text-link. */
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

/* Phones: the same 1.5rem side gutter as the rest of the site's pages. */
@media (max-width: 640px) {
  .publications-band {
    --band-pad: 1.5rem;
  }
}
</style>
