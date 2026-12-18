<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'
import { OPEN_ACCESS_REPORT_PDF, OPEN_ACCESS_REPORT_SLUG } from '../lib/openAccess'

interface OwnedProduct {
  id: string
  slug: string
  name: string
  description: string | null
  content_url: string | null
  storage_path: string | null
}

// The country time series (Pro and Enterprise) have a storage_path (see
// schema.sql) but the actual files haven't been uploaded yet - rather than
// let "Open" 403 against an object that doesn't exist, call them out as
// not ready yet. Remove a slug here once its file is in the product-files
// bucket.
const COMING_SOON_SLUGS = new Set(['country-time-series', 'country-time-series-enterprise'])

// The matrix has no file in Storage: download-product builds the part of
// it the caller's license covers straight from the database (see
// matrix_export_for_caller in schema.sql), so it gets a download button
// even though storage_path is empty.
const MATRIX_SLUG = 'bilateral-remittance-matrix'

function isDownloadable(product: OwnedProduct) {
  return Boolean(product.storage_path) || product.slug === MATRIX_SLUG
}

const { user } = useAuth()
const products = ref<OwnedProduct[]>([])
const loading = ref(true)
const error = ref('')
// Keyed by product id - set while that product's signed URL is being
// minted, so only the button that was clicked shows "Preparing…".
const openPending = ref<Set<string>>(new Set())
const openError = ref<Record<string, string>>({})

onMounted(async () => {
  if (!user.value) return
  const { data, error: queryError } = await supabase
    .from('purchases')
    .select('products ( id, slug, name, description, content_url, storage_path )')
    .eq('user_id', user.value.id)

  if (queryError) {
    error.value = queryError.message
  } else {
    products.value = ((data ?? []) as unknown as { products: OwnedProduct | null }[])
      .map((row) => row.products)
      .filter((product): product is OwnedProduct => product !== null)
  }
  loading.value = false
})

function contactMailto(name: string) {
  const subject = `Access request – ${name}`
  return `mailto:contact@rathaglobal.com?subject=${encodeURIComponent(subject)}`
}

// storage_path lives in a private bucket - the download-product Edge
// Function is what actually fetches it (RLS there only lets that succeed
// for a user with a matching purchases row, same as a signed URL would),
// and stamps the caller's name/license number onto a PDF's first page
// before returning it. The blob URL this creates is only ever held in
// this tab, so there's nothing long-lived to leak if it's shared around.
async function openStoredFile(product: OwnedProduct) {
  if (!isDownloadable(product)) return
  openError.value = { ...openError.value, [product.id]: '' }
  openPending.value = new Set(openPending.value).add(product.id)
  try {
    const { data, error: fnError } = await supabase.functions.invoke('download-product', {
      body: { slug: product.slug },
    })
    if (fnError) {
      // The function's own message (e.g. a matrix license that isn't set
      // up yet) is more useful than the generic one below, when it sent one.
      const context = (fnError as { context?: unknown }).context
      const body = context instanceof Response ? await context.json().catch(() => null) : null
      if (body && typeof body.error === 'string') {
        openError.value = { ...openError.value, [product.id]: body.error }
        return
      }
      throw fnError
    }
    if (!data) throw new Error('No file returned')
    const blob = data instanceof Blob ? data : new Blob([data])
    const url = URL.createObjectURL(blob)
    if (blob.type === 'application/pdf') {
      window.open(url, '_blank', 'noopener')
    } else {
      // A zip (the CSV datasets and the matrix) comes back as
      // application/octet-stream with no name the browser can see, so
      // save it under a name of our own instead of opening a tab.
      const link = document.createElement('a')
      link.href = url
      link.download = `${product.slug}.zip`
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    }
  } catch {
    openError.value = { ...openError.value, [product.id]: "Couldn't open this file - try again." }
  } finally {
    const next = new Set(openPending.value)
    next.delete(product.id)
    openPending.value = next
  }
}
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="owned-title">
      <div class="content-container">
        <p class="eyebrow">Account</p>
        <h1 id="owned-title">Your products</h1>

        <p v-if="loading">Loading…</p>
        <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="products.length === 0">
          You don't own any products yet. <RouterLink to="/publications">Browse publications</RouterLink>.
        </p>
        <div v-else class="owned-list">
          <div v-for="product in products" :key="product.id" class="owned-product">
            <h2 class="owned-product-name">{{ product.name }}</h2>
            <p v-if="product.description" class="owned-product-description">
              {{ product.description }}
            </p>
            <p v-if="COMING_SOON_SLUGS.has(product.slug)" class="owned-product-coming-soon">
              Coming soon
            </p>
            <a
              v-else-if="product.slug === OPEN_ACCESS_REPORT_SLUG"
              class="button owned-product-access"
              :href="OPEN_ACCESS_REPORT_PDF"
              target="_blank"
              rel="noopener"
              >Open</a
            >
            <a
              v-else-if="product.content_url"
              class="button owned-product-access"
              :href="product.content_url"
              target="_blank"
              rel="noopener"
              >Open</a
            >
            <button
              v-else-if="isDownloadable(product)"
              type="button"
              class="button owned-product-access"
              :disabled="openPending.has(product.id)"
              @click="openStoredFile(product)"
            >
              {{ openPending.has(product.id) ? 'Preparing…' : 'Open' }}
            </button>
            <a v-else class="button owned-product-secondary" :href="contactMailto(product.name)"
              >Contact us for access</a
            >
            <p v-if="openError[product.id]" class="form-error owned-product-error" role="alert">
              {{ openError[product.id] }}
            </p>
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
  max-width: 40rem;
  margin: 0 auto;
}

#owned-title {
  margin-bottom: 1.5rem;
}

.owned-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
  gap: 1.5rem;
}

/* Same layered hover lift used by the home page's post cards (HomeView.vue
   .latest-post-card/.featured-post-card) and by ProductsView's own cards -
   a soft lift + shadow instead of a flat bordered box sitting dead on the
   page. */
.owned-product {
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

.owned-product:hover,
.owned-product:focus-within {
  transform: translateY(-3px);
  border-color: var(--color-terracotta);
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.03),
    0 3px 8px rgba(0, 0, 0, 0.05),
    0 10px 20px rgba(0, 0, 0, 0.06);
}

.owned-product-name {
  margin: 0 0 0.5rem;
  font-size: 1.25rem;
}

.owned-product-name::after {
  display: none;
}

/* Grows to fill the card so every card's button lands at the same height
   regardless of how long its description runs. */
.owned-product-description {
  flex: 1;
  margin: 0;
}

.owned-product-access {
  align-self: flex-start;
  margin-top: 1.25rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
}

.owned-product-access:hover,
.owned-product-access:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
}

.owned-product-access:disabled {
  opacity: 0.6;
  cursor: not-allowed;
  transform: none;
}

.owned-product-error {
  margin: 0.5rem 0 0;
  font-size: 0.85rem;
}

/* Same quiet uppercase-tag treatment as ProductsView's open-access/owned
   labels - this is a status, not an action, so it doesn't get a button. */
.owned-product-coming-soon {
  align-self: flex-start;
  margin: 1.25rem 0 0;
  padding: 0.2rem 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.75rem;
}

/* Deliberately left on the plain `.button` look (paper/indigo, brass
   border) rather than the terracotta fill above - there's no direct
   content to open here, just a prompt to reach out, so it shouldn't
   compete with .owned-product-access for attention. */
.owned-product-secondary {
  align-self: flex-start;
  margin-top: 1.25rem;
}

.form-error {
  color: var(--color-terracotta);
}
</style>
