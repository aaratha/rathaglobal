<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { supabase } from '../lib/supabase'
import { setMeta } from '../composables/useMeta'

interface Product {
  id: string
  slug: string
  name: string
  description: string | null
  content_url: string | null
}

const route = useRoute()
const product = ref<Product | null>(null)
const loading = ref(true)
const notFound = ref(false)
const error = ref('')

function contactMailto(name: string) {
  const subject = `Access inquiry – ${name}`
  const body = `Hi Ratha Global team,\n\nI'd like to access ${name}. Could you send pricing and next steps?\n\nThanks,`
  return `mailto:contact@rathaglobal.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

// Picks how to render the preview pane from the file's extension - good
// enough for the open-access report (PDF) and data (spreadsheet) without
// needing a separate "kind" column just for this.
type PreviewKind = 'pdf' | 'image' | 'none'

function previewKind(url: string): PreviewKind {
  const path = url.split(/[#?]/)[0]!.toLowerCase()
  if (path.endsWith('.pdf')) return 'pdf'
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(path)) return 'image'
  return 'none'
}

const preview = computed(() =>
  product.value?.content_url ? previewKind(product.value.content_url) : 'none',
)

async function loadProduct(slug: string) {
  loading.value = true
  notFound.value = false
  error.value = ''
  product.value = null

  const { data, error: queryError } = await supabase
    .from('products')
    .select('id, slug, name, description, content_url')
    .eq('slug', slug)
    // An unlisted product (private custom bundle) shows as not found here.
    .eq('listed', true)
    .maybeSingle()

  if (queryError) {
    error.value = queryError.message
  } else if (!data) {
    notFound.value = true
  } else {
    product.value = data
  }
  loading.value = false
}

onMounted(() => loadProduct(route.params.slug as string))

watch(
  () => route.params.slug,
  (slug) => {
    if (typeof slug === 'string') loadProduct(slug)
  },
)

watch(
  product,
  (p) => {
    if (!p) return
    setMeta({
      title: `${p.name} | Ratha Global`,
      description: p.description ?? `${p.name} from Ratha Global.`,
      path: `/publications/${p.slug}`,
    })
  },
  { immediate: true },
)
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="product-title">
      <div class="content-container">
        <p class="back-link"><RouterLink to="/publications">All publications</RouterLink></p>

        <p v-if="loading">Loading…</p>
        <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="notFound">
          This item doesn't exist. <RouterLink to="/publications">Browse publications</RouterLink>.
        </p>
        <template v-else-if="product">
          <p class="eyebrow">Publications</p>
          <h1 id="product-title">{{ product.name }}</h1>
          <p v-if="product.description" class="product-description">{{ product.description }}</p>

          <template v-if="product.content_url">
            <div class="preview-pane">
              <iframe
                v-if="preview === 'pdf'"
                :src="product.content_url"
                class="preview-frame"
                title="Document preview"
              />
              <img
                v-else-if="preview === 'image'"
                v-lightbox
                :src="product.content_url"
                class="preview-image"
                :alt="`Preview of ${product.name}`"
              />
              <p v-else class="preview-fallback">
                A preview isn't available for this file - use the download options below.
              </p>
            </div>

            <div class="download-actions">
              <a class="button product-cta" :href="product.content_url" download>Download</a>
              <a
                class="button product-secondary-cta"
                :href="product.content_url"
                target="_blank"
                rel="noopener"
                >Open in new tab</a
              >
            </div>
          </template>

          <template v-else>
            <p class="products-note">This item isn't self-serve yet.</p>
            <a class="button product-cta" :href="contactMailto(product.name)">Request via email</a>
          </template>
        </template>
      </div>
    </section>
  </main>
</template>

<style scoped>
section {
  padding-top: 1.1rem;
  padding-bottom: 1.1rem;
}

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

.back-link {
  margin: 0 0 1.5rem;
  font-size: 0.85rem;
}

#product-title {
  margin-bottom: 0.75rem;
}

.product-description {
  margin: 0 0 1.5rem;
}

.preview-pane {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 32rem;
  margin-top: 1rem;
  border: 1px solid var(--rule);
  background: var(--color-paper);
}

.preview-frame {
  width: 100%;
  height: 32rem;
  border: none;
}

.preview-image {
  max-width: 100%;
  max-height: 32rem;
  object-fit: contain;
}

.preview-fallback {
  margin: 0;
  padding: 2rem;
  color: var(--color-moss);
  text-align: center;
}

.download-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 1.5rem;
}

.product-cta {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
}

.product-cta:hover,
.product-cta:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
}

.product-secondary-cta {
  /* Plain `.button` look (paper/indigo, brass border) - sits beside the
     terracotta download CTA without competing with it for attention. */
}

.products-note {
  margin: 1.5rem 0 1rem;
  color: var(--color-moss);
}

.form-error {
  color: var(--color-terracotta);
}
</style>
