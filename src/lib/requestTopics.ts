// Things a visitor can ask us to price that aren't products in the
// catalogue: Publications lists them after the products, and its buttons
// put them in the cart's request like any other item (by slug). The
// request-price Edge Function carries the same list, to name them in the
// request it sends us.
export const REQUEST_TOPICS: Record<string, string> = {
  subscription: 'Subscription: December 2026 and June 2027 editions',
  'custom-work': 'Custom work',
}
