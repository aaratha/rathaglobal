<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { supabase } from '../lib/supabase'
import { useAuth } from '../composables/useAuth'

interface PurchaseRow {
  id: string
  purchased_at: string
  stripe_payment_intent_id: string | null
  // Set for paid Professional/Enterprise purchases (schema.sql's
  // assign_purchase_license_number); null for the free Open Access grant.
  license_number: string | null
  products: { name: string; slug: string } | null
}

const { user } = useAuth()
const purchases = ref<PurchaseRow[]>([])
const loading = ref(true)
const error = ref('')
// Keyed by purchase id - fetched from Stripe on click (receipt-url Edge
// Function), not up front, since most of these never get opened.
const receiptPending = ref<Set<string>>(new Set())
const receiptError = ref<Record<string, string>>({})

onMounted(async () => {
  if (!user.value) return
  const userId = user.value.id
  const query = (columns: string) =>
    supabase
      .from('purchases')
      .select(columns)
      .eq('user_id', userId)
      .order('purchased_at', { ascending: false })
  let { data, error: queryError } = await query(
    'id, purchased_at, stripe_payment_intent_id, license_number, products ( name, slug )',
  )
  // 42703 = undefined column: the database hasn't had
  // purchase-license-numbers.sql run yet. List purchases without license
  // numbers rather than failing the whole page.
  if (queryError?.code === '42703') {
    ;({ data, error: queryError } = await query(
      'id, purchased_at, stripe_payment_intent_id, products ( name, slug )',
    ))
  }

  if (queryError) {
    error.value = queryError.message
  } else {
    purchases.value = (data ?? []) as unknown as PurchaseRow[]
  }
  loading.value = false
})

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

// Bundle items and the free Open Access grant have no payment of their
// own (stripe_payment_intent_id is null) - only the item actually charged
// gets a receipt link. Opened in a new tab since it's Stripe's own hosted
// page, not part of this site.
async function viewReceipt(purchase: PurchaseRow) {
  if (!purchase.stripe_payment_intent_id) return
  receiptError.value = { ...receiptError.value, [purchase.id]: '' }
  receiptPending.value = new Set(receiptPending.value).add(purchase.id)
  try {
    const { data, error: fnError } = await supabase.functions.invoke('receipt-url', {
      body: { payment_intent_id: purchase.stripe_payment_intent_id },
    })
    if (fnError || !data?.url) throw fnError ?? new Error('No receipt URL returned')
    window.open(data.url, '_blank', 'noopener')
  } catch {
    receiptError.value = {
      ...receiptError.value,
      [purchase.id]: "Couldn't open the receipt - try again.",
    }
  } finally {
    const next = new Set(receiptPending.value)
    next.delete(purchase.id)
    receiptPending.value = next
  }
}
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="purchases-title">
      <div class="content-container">
        <p class="eyebrow">Account</p>
        <h1 id="purchases-title">Purchase history</h1>

        <p v-if="loading">Loading…</p>
        <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
        <p v-else-if="purchases.length === 0">
          You haven't purchased anything yet. <RouterLink to="/publications">Browse publications</RouterLink>.
        </p>
        <ul v-else class="purchase-list">
          <li v-for="purchase in purchases" :key="purchase.id">
            <div class="purchase-row">
              <p class="purchase-name">{{ purchase.products?.name ?? 'Unknown product' }}</p>
              <p class="purchase-meta purchase-date">{{ formatDate(purchase.purchased_at) }}</p>
              <p v-if="purchase.license_number" class="purchase-meta purchase-license">
                License {{ purchase.license_number }}
              </p>
              <button
                v-if="purchase.stripe_payment_intent_id"
                type="button"
                class="purchase-receipt-link"
                :disabled="receiptPending.has(purchase.id)"
                @click="viewReceipt(purchase)"
              >
                {{ receiptPending.has(purchase.id) ? 'Opening…' : 'View receipt' }}
              </button>
            </div>
            <p v-if="receiptError[purchase.id]" class="form-error purchase-receipt-error" role="alert">
              {{ receiptError[purchase.id] }}
            </p>
          </li>
        </ul>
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

#purchases-title {
  margin-bottom: 1.5rem;
}

.purchase-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.purchase-list li {
  padding: 0.9rem 0;
  border-bottom: 1px solid rgba(168, 137, 88, 0.35);
}

/* Line 1 is always the product name with the date on the right. Line 2
   only appears when the purchase has something to put there: its license
   number on the left and View receipt on the right. A free report has
   neither, so its row is just the one line. Grid rows are created only
   for items that are present, so no empty second line is left behind.
     product name    | date
     License number  | View receipt   (paid purchases only)
   A long product name wraps within the left column. */
.purchase-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: 1rem;
  row-gap: 0.2rem;
  align-items: baseline;
}

.purchase-name {
  grid-column: 1;
  grid-row: 1;
  margin: 0;
  color: var(--color-indigo);
  overflow-wrap: anywhere;
}

.purchase-date {
  grid-column: 2;
  grid-row: 1;
  justify-self: end;
  white-space: nowrap;
}

.purchase-license {
  grid-column: 1;
  grid-row: 2;
}

.purchase-receipt-link {
  grid-column: 2;
  grid-row: 2;
  justify-self: end;
}

.purchase-meta {
  margin: 0;
  color: var(--color-moss);
  font-size: 0.85rem;
}

/* Plain text link, not a button - this is a secondary "also here if you
   need it" action next to the name/date, not the row's main content. */
.purchase-receipt-link {
  padding: 0;
  border: none;
  background: none;
  color: var(--color-moss);
  font: inherit;
  font-size: 0.85rem;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}

.purchase-receipt-link:hover,
.purchase-receipt-link:focus-visible {
  color: var(--color-terracotta);
}

.purchase-receipt-link:disabled {
  cursor: default;
  opacity: 0.6;
}

.purchase-receipt-error {
  margin: 0.4rem 0 0;
  font-size: 0.85rem;
}

.form-error {
  color: var(--color-terracotta);
}
</style>
