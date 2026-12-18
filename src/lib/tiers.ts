// The three access tiers, as both pages that compare them describe them:
// SubscribeView's short comparison table and PublicationsView's columns.
// One copy here so the two never drift apart (they had: "December
// edition" on one, "December 2026 edition" on the other). Users and
// editions follow Terms v1.1 Schedule 1. No prices here, ever - this
// repository is public; the one price on the site comes live from Stripe
// (product-price Edge Function).

export type Tier = 'open' | 'professional' | 'enterprise'

export interface TierInfo {
  tier: Tier
  label: string
  // Who it's for and which editions, e.g. "1 named user · December 2026 edition".
  sublabel: string
}

export const TIERS: TierInfo[] = [
  { tier: 'open', label: 'Open Access', sublabel: 'Free for everyone · December 2026 edition' },
  { tier: 'professional', label: 'Professional', sublabel: '1 named user · December 2026 edition' },
  {
    tier: 'enterprise',
    label: 'Enterprise',
    sublabel: 'Up to 10 named users · December 2026 and June 2027 editions',
  },
]
