import { supabase } from './supabase'

// A self-serve item's price, live from Stripe (product-price Edge
// Function) - never hardcoded in this public repository (CLAUDE.local.md
// section 1, rule 3). The list price is shown with the processing fee
// beside it; the total (what Stripe's page then charges) is the fallback
// when product-price can't split the two.
export interface LivePrice {
  // What the card is charged, fee included, formatted.
  total: string
  // The list price, formatted, and the fee on top of it (null = show the
  // total with "Includes processing fees").
  list: string | null
  feePercent: number | null
  // The same in cents, for adding several items up in the cart.
  amount: number | null
  listAmount: number | null
  currency: string | null
  // Pay-first checkout is on (the PAY_FIRST_CHECKOUT secret): a signed-out
  // visitor's Buy Now goes straight to Stripe.
  payFirst: boolean
}

// null for anything not sold online (product-price answers with no price).
export async function fetchLivePrice(slug: string): Promise<LivePrice | null> {
  const { data } = await supabase.functions.invoke('product-price', { body: { slug } })
  if (!data?.formatted) return null
  return {
    total: data.formatted,
    list: data.list_formatted ?? null,
    feePercent: data.fee_percent ?? null,
    amount: typeof data.amount === 'number' ? data.amount : null,
    listAmount: typeof data.list_amount === 'number' ? data.list_amount : null,
    currency: data.currency ?? null,
    payFirst: data.pay_first === true,
  }
}

export function formatCents(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
  }).format(amount / 100)
}
