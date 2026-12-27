<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { DownloadError, downloadProductFile } from '../lib/downloadProduct'
import { splitName } from '../lib/productName'
import { TIERS, type Tier } from '../lib/tiers'

// Everything the signed-in user owns, by tier: one card per item they can
// open or download. Bundles aren't cards of their own - a bundle has no
// file - so the items it unlocks say "In your ... Bundle" instead.

interface OwnedProduct {
  id: string
  slug: string
  name: string
  tier: Tier | null
  content_url: string | null
  storage_path: string | null
}

// What each item is, in a line, and what the button gets you. Short on
// purpose: the full descriptions are on Reports & Data.
const ITEM_NOTES: Record<string, string> = {
  'grr-report': 'The full report, December 2026 edition. A PDF stamped with your name.',
  'country-time-series':
    'Annual inward and outward remittances for 218 economies. A CSV, zipped with its license.',
  'country-time-series-enterprise':
    'Annual inward and outward remittances for 218 economies, with the 2027 forecast. A CSV, zipped with its license.',
  'bilateral-remittance-matrix': 'The corridors your license covers. Zipped with your license.',
}

// Which item comes first within a tier.
const ITEM_ORDER = [
  'grr-report',
  'bilateral-remittance-matrix',
  'country-time-series-enterprise',
  'country-time-series',
]

// The matrix has no file in Storage: download-product builds the part of
// it the caller's license covers straight from the database (see
// matrix_export_for_caller in schema.sql), or hands over the license's own
// files (license_files_for_caller), so it's downloadable without a
// storage_path.
const MATRIX_SLUG = 'bilateral-remittance-matrix'

// The free Open Access report has been withdrawn. Every account was
// granted it at sign-up (handle_new_user in schema.sql), so it's still
// among an account's purchases: it's left out of the list here, and
// someone without the Pro report is pointed to that instead.
const OPEN_ACCESS_REPORT_SLUG = 'open-access-report'
const PRO_REPORT_SLUG = 'grr-report'

const { user } = useAuth()
const products = ref<OwnedProduct[]>([])
// Item id -> the owned bundle that includes it. The item is listed under
// that bundle's tier (Report Pro in an Enterprise Bundle shows under
// Enterprise).
const viaBundle = ref<Record<string, { name: string; tier: Tier }>>({})
// Storage paths whose file isn't uploaded yet ("Coming Soon").
const missingFiles = ref<Set<string>>(new Set())
// The user's Enterprise seat numbers, e.g. RG-1A5F0F04-01.
const seatNumbers = ref<string[]>([])
const loading = ref(true)
const error = ref('')
// Had the free report and doesn't have the Pro one.
const pointToPro = ref(false)
const pending = ref<Set<string>>(new Set())
const itemError = ref<Record<string, string>>({})

function isBundle(product: OwnedProduct) {
  return !product.storage_path && !product.content_url && product.slug.endsWith('-bundle')
}

// Whether a file in the private bucket exists. RLS lets a buyer see only
// their own purchased objects, which is all this needs; on any error it
// assumes the file is there and lets the download say otherwise.
async function fileExists(path: string) {
  const slash = path.lastIndexOf('/')
  const folder = path.slice(0, slash)
  const name = path.slice(slash + 1)
  const { data, error: listError } = await supabase.storage
    .from('product-files')
    .list(folder, { search: name, limit: 10 })
  if (listError) return true
  return (data ?? []).some((object) => object.name === name)
}

onMounted(async () => {
  if (!user.value) return
  const [purchasesResult, seatsResult] = await Promise.all([
    supabase
      .from('purchases')
      .select('products ( id, slug, name, tier, content_url, storage_path )')
      .eq('user_id', user.value.id),
    supabase
      .from('license_seats')
      .select('license_number')
      .eq('user_id', user.value.id)
      .eq('status', 'active'),
  ])

  if (purchasesResult.error) {
    error.value = purchasesResult.error.message
    loading.value = false
    return
  }
  const purchased = (
    (purchasesResult.data ?? []) as unknown as { products: OwnedProduct | null }[]
  )
    .map((row) => row.products)
    .filter((product): product is OwnedProduct => product !== null)
  const owned = purchased.filter((product) => product.slug !== OPEN_ACCESS_REPORT_SLUG)
  pointToPro.value =
    owned.length < purchased.length && !owned.some((product) => product.slug === PRO_REPORT_SLUG)
  products.value = owned
  seatNumbers.value = (seatsResult.data ?? [])
    .map((row) => row.license_number as string | null)
    .filter((n): n is string => Boolean(n))

  const bundles = owned.filter(isBundle)
  if (bundles.length) {
    const { data: items } = await supabase
      .from('bundle_items')
      .select('bundle_product_id, item_product_id')
      .in(
        'bundle_product_id',
        bundles.map((b) => b.id),
      )
    const byId = new Map(bundles.map((b) => [b.id, b]))
    // An Enterprise bundle wins over a Professional one for the same item.
    const entries: Record<string, { name: string; tier: Tier }> = {}
    for (const row of items ?? []) {
      const bundle = byId.get(row.bundle_product_id)
      if (!bundle) continue
      const tier = bundle.tier ?? 'professional'
      if (!entries[row.item_product_id] || tier === 'enterprise') {
        entries[row.item_product_id] = { name: bundle.name, tier }
      }
    }
    viaBundle.value = entries
  }

  const stored = owned.filter((p) => p.storage_path && !p.content_url)
  const checks = await Promise.all(
    stored.map(async (p) => [p.storage_path!, await fileExists(p.storage_path!)] as const),
  )
  missingFiles.value = new Set(checks.filter(([, exists]) => !exists).map(([path]) => path))
  loading.value = false
})

type Action =
  | { kind: 'link'; href: string; label: string }
  | { kind: 'download'; label: string }
  | { kind: 'soon' }
  | { kind: 'contact'; href: string }

function actionFor(product: OwnedProduct): Action {
  if (product.content_url) return { kind: 'link', href: product.content_url, label: 'Open' }
  if (product.storage_path) {
    if (missingFiles.value.has(product.storage_path)) return { kind: 'soon' }
    return {
      kind: 'download',
      label: product.storage_path.endsWith('.pdf') ? 'Download PDF' : 'Download Zip',
    }
  }
  if (product.slug === MATRIX_SLUG) return { kind: 'download', label: 'Download Zip' }
  const subject = `Access request – ${product.name}`
  return {
    kind: 'contact',
    href: `mailto:contact@rathaglobal.com?subject=${encodeURIComponent(subject)}`,
  }
}

const groups = computed(() =>
  TIERS.map((info) => ({
    ...info,
    items: products.value
      .filter((p) => groupTier(p) === info.tier && !isBundle(p))
      .sort((a, b) => rank(a.slug) - rank(b.slug)),
  })).filter((group) => group.items.length > 0),
)

function groupTier(product: OwnedProduct): Tier {
  return viaBundle.value[product.id]?.tier ?? product.tier ?? 'professional'
}

function rank(slug: string) {
  const i = ITEM_ORDER.indexOf(slug)
  return i === -1 ? ITEM_ORDER.length : i
}

async function download(product: OwnedProduct) {
  itemError.value = { ...itemError.value, [product.id]: '' }
  pending.value = new Set(pending.value).add(product.id)
  try {
    // Seat holders' zips carry their license number in the name. One seat
    // is the usual case; with several, the first is a fine label.
    const seat = groupTier(product) === 'enterprise' ? (seatNumbers.value[0] ?? null) : null
    await downloadProductFile(product.slug, product.storage_path, seat)
  } catch (err) {
    itemError.value = {
      ...itemError.value,
      [product.id]:
        err instanceof DownloadError ? err.message : "Couldn't prepare this download - try again.",
    }
  } finally {
    const next = new Set(pending.value)
    next.delete(product.id)
    pending.value = next
  }
}
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="owned-title">
      <div class="content-container">
        <p class="eyebrow">Account</p>
        <h1 id="owned-title">Your Products</h1>
        <p v-if="seatNumbers.length" class="owned-seats">
          License {{ seatNumbers.length > 1 ? 'numbers' : 'number' }}:
          <strong>{{ seatNumbers.join(', ') }}</strong>
        </p>

        <p v-if="pointToPro" class="owned-pro-note">
          The free Open Access edition of the report is no longer offered. The full report is the
          Global Remittances Report Pro.
          <RouterLink to="/publications#grr-report">Get the Pro Report</RouterLink>
        </p>

        <p v-if="loading">Loading…</p>
        <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="groups.length === 0">
          You don't own any products yet.
          <RouterLink to="/publications">Browse Reports &amp; Data</RouterLink>.
        </p>

        <template v-else>
          <section
            v-for="group in groups"
            :key="group.tier"
            class="owned-group"
            :aria-labelledby="`owned-${group.tier}`"
          >
            <header class="owned-group-header">
              <h2 :id="`owned-${group.tier}`" class="owned-group-title">{{ group.label }}</h2>
              <p class="owned-group-users">{{ group.users }}</p>
            </header>

            <ul class="owned-list">
              <li v-for="product in group.items" :key="product.id" class="owned-product">
                <p v-if="viaBundle[product.id]" class="owned-product-via">
                  In your {{ viaBundle[product.id]!.name }}
                </p>
                <h3 class="owned-product-name">
                  {{ splitName(product.name).main }}
                  <span v-if="splitName(product.name).tierWord" class="owned-product-tier">{{
                    splitName(product.name).tierWord
                  }}</span>
                </h3>
                <p v-if="splitName(product.name).detail" class="owned-product-detail">
                  {{ splitName(product.name).detail }}
                </p>
                <p v-if="ITEM_NOTES[product.slug]" class="owned-product-note">
                  {{ ITEM_NOTES[product.slug] }}
                </p>

                <div class="owned-product-actions">
                  <template v-for="action in [actionFor(product)]" :key="action.kind">
                    <a
                      v-if="action.kind === 'link'"
                      class="button owned-product-access"
                      :href="action.href"
                      target="_blank"
                      rel="noopener"
                      >{{ action.label }}</a
                    >
                    <button
                      v-else-if="action.kind === 'download'"
                      type="button"
                      class="button owned-product-access"
                      :disabled="pending.has(product.id)"
                      @click="download(product)"
                    >
                      {{ pending.has(product.id) ? 'Preparing…' : action.label }}
                    </button>
                    <p v-else-if="action.kind === 'soon'" class="owned-product-soon">Coming Soon</p>
                    <a v-else class="button" :href="action.href">Contact Us for Access</a>
                  </template>
                </div>
                <p v-if="itemError[product.id]" class="form-error owned-product-error" role="alert">
                  {{ itemError[product.id] }}
                </p>
              </li>
            </ul>
          </section>

          <p class="owned-footnote">
            Questions about your products:
            <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>.
          </p>
        </template>
      </div>
    </section>
  </main>
</template>

<style scoped>
/* Shown to an account that had the free report (now withdrawn). */
.owned-pro-note {
  margin: 0 0 1.5rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-moss);
  color: var(--color-moss);
  font-size: 0.92rem;
  line-height: 1.5;
}

.owned-pro-note a {
  font-weight: 700;
  white-space: nowrap;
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
  max-width: 60rem;
  margin: 0 auto;
}

#owned-title {
  margin-bottom: 0.75rem;
}

.owned-seats {
  margin: 0 0 1.5rem;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.85rem;
  letter-spacing: 0.02em;
}

.owned-seats strong {
  color: var(--color-indigo);
  letter-spacing: 0.04em;
}

/* Nested sections: no extra gutters of their own. */
.owned-group {
  padding: 0;
  margin-top: 2rem;
}

.owned-group-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 1rem;
  padding-bottom: 0.5rem;
  margin-bottom: 1rem;
  border-bottom: 1px solid var(--rule);
}

.owned-group-title {
  margin: 0;
  font-size: 1.35rem;
}

.owned-group-title::after {
  display: none;
}

.owned-group-users {
  margin: 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.owned-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: 1.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Same layered hover lift as the home page's post cards. */
.owned-product {
  display: flex;
  flex-direction: column;
  padding: 1.35rem 1.5rem 1.5rem;
  border: 1px solid var(--rule);
  background: var(--color-paper);
  transition:
    transform 0.25s ease,
    border-color 0.25s ease,
    box-shadow 0.25s ease;
}

.owned-product:hover,
.owned-product:focus-within {
  transform: translateY(-3px);
  border-color: var(--color-terracotta);
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.03),
    0 3px 8px rgba(0, 0, 0, 0.05),
    0 10px 20px rgba(0, 0, 0, 0.06);
}

.owned-product-via {
  margin: 0 0 0.4rem;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.owned-product-name {
  margin: 0;
  font-size: 1.2rem;
  line-height: 1.3;
}

.owned-product-name::after {
  display: none;
}

/* The tier word in narrow capitals (Barlow Condensed), so it reads as a
   label on the name without widening it. */
.owned-product-tier {
  color: var(--color-terracotta);
  font-family: 'Barlow Condensed', 'Arial Narrow', 'Helvetica Neue', sans-serif;
  font-size: 0.95em;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.owned-product-detail {
  margin: 0.2rem 0 0;
  color: var(--color-moss);
  font-size: 0.85rem;
}

/* Grows to fill the card so every card's button lands at the same height. */
.owned-product-note {
  flex: 1;
  margin: 0.75rem 0 0;
  font-size: 0.95rem;
  line-height: 1.5;
}

.owned-product-actions {
  margin-top: 1.25rem;
}

.owned-product-access {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
}

.owned-product-access:hover,
.owned-product-access:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
}

.owned-product-access:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

/* A status, not an action, so it doesn't get a button. */
.owned-product-soon {
  margin: 0;
  padding: 0.2rem 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.75rem;
}

.owned-product-error {
  margin: 0.5rem 0 0;
  font-size: 0.85rem;
}

.owned-footnote {
  margin: 2.5rem 0 0;
  color: var(--color-moss);
  font-size: 0.85rem;
}

.form-error {
  color: var(--color-terracotta);
}
</style>
