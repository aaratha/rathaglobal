// Leaving for Stripe's checkout page. Coming back with the browser's Back
// button (or a swipe back on a phone), the browser may restore this page
// from its back/forward cache exactly as it was left: a button stuck on
// "Starting checkout…", or, after a finished purchase, still offering to
// buy what's now owned. So note the trip, and reload such a restored page
// (watchCheckoutReturn, from main.ts) to show it fresh.
const KEY = 'rg-left-for-checkout'

export function goToCheckout(url: string) {
  try {
    sessionStorage.setItem(KEY, '1')
  } catch {
    // Storage blocked: the page just won't refresh itself on Back.
  }
  window.location.href = url
}

export function watchCheckoutReturn() {
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    let left = false
    try {
      left = sessionStorage.getItem(KEY) === '1'
      sessionStorage.removeItem(KEY)
    } catch {
      return
    }
    if (left) window.location.reload()
  })
}
