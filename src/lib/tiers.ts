// The three access tiers, as PublicationsView's columns describe them,
// with the cart and account pages reading editions from here too. Users and
// editions follow Terms v1.1 Schedule 1. No prices here, ever - this
// repository is public; the one price on the site comes live from Stripe
// (product-price Edge Function).

export type Tier = 'open' | 'professional' | 'enterprise'

// One issue of the report and data. A pre-order edition isn't out yet:
// it can be requested now and is delivered on release.
export interface Edition {
  id: string
  label: string
  preorder?: boolean
}

export const EDITIONS: Edition[] = [
  { id: '2026-12', label: 'December 2026' },
  { id: '2027-06', label: 'June 2027', preorder: true },
]

export const CURRENT_EDITION_ID = '2026-12'

// True when a choice of editions is just the current one - the only
// edition sold online (Stripe prices are for it). Anything else is requested.
export function isCurrentEditionOnly(editions: string[]) {
  return editions.length === 1 && editions[0] === CURRENT_EDITION_ID
}

// The subscription: a Professional item taken for the December 2026 and
// June 2027 editions together saves this much on the June 2027 edition's
// price (Terms v1.1, 4.3 and Schedule 1). Enterprise editions are quoted on
// request. A rate, not a price.
export const SUBSCRIPTION_DISCOUNT_PERCENT = 33

export function editionLabel(id: string) {
  const edition = EDITIONS.find((e) => e.id === id)
  if (!edition) return id
  return edition.preorder ? `${edition.label} (pre-order)` : edition.label
}

export interface TierInfo {
  tier: Tier
  label: string
  // Who it's for, e.g. "1 named user".
  users: string
  // Who it's for and which editions, e.g. "1 named user · December 2026 edition".
  sublabel: string
  // Edition ids this tier can be bought or requested for.
  editions: string[]
  // Whether buyers pick among those editions (edition tabs on its
  // Publications column and in the cart). Otherwise every item covers all
  // of them.
  chooseEditions?: boolean
}

export const TIERS: TierInfo[] = [
  {
    tier: 'open',
    label: 'Open Access',
    users: 'Free for everyone',
    sublabel: 'Free for everyone · December 2026 edition',
    editions: ['2026-12'],
  },
  {
    tier: 'professional',
    label: 'Professional',
    users: '1 named user',
    sublabel: '1 named user · December 2026 and June 2027 editions',
    editions: ['2026-12', '2027-06'],
    chooseEditions: true,
  },
  {
    tier: 'enterprise',
    label: 'Enterprise',
    users: 'Up to 10 named users',
    sublabel: 'Up to 10 named users · December 2026 and June 2027 editions',
    editions: ['2026-12', '2027-06'],
    chooseEditions: true,
  },
]
