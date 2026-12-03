import { computed, ref, watch } from 'vue'

// Module-level singleton (same pattern as useAuth.ts) so every component
// that calls useCart() shares one cart, not a fresh empty one each time.
const STORAGE_KEY = 'ratha-global-cart'

function loadStoredIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? new Set(JSON.parse(raw)) : new Set()
  } catch {
    // Private browsing, cleared site data, etc. - start with an empty cart
    // rather than failing to load the page.
    return new Set()
  }
}

const cartIds = ref<Set<string>>(loadStoredIds())

watch(
  cartIds,
  (ids) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...ids]))
    } catch {
      // Cart just won't persist across reloads in that case - harmless.
    }
  },
  { deep: true },
)

export function useCart() {
  function isInCart(productId: string) {
    return cartIds.value.has(productId)
  }

  function addToCart(productId: string) {
    cartIds.value = new Set(cartIds.value).add(productId)
  }

  function removeFromCart(productId: string) {
    const next = new Set(cartIds.value)
    next.delete(productId)
    cartIds.value = next
  }

  function toggleInCart(productId: string) {
    if (isInCart(productId)) {
      removeFromCart(productId)
    } else {
      addToCart(productId)
    }
  }

  function clearCart() {
    cartIds.value = new Set()
  }

  const cartCount = computed(() => cartIds.value.size)

  return { cartIds, cartCount, isInCart, addToCart, removeFromCart, toggleInCart, clearCart }
}
