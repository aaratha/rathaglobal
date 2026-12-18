import { computed, ref } from 'vue'
import { CURRENT_EDITION_ID } from '../lib/tiers'

// The cart: which products a visitor has picked, and for which editions.
// Kept in localStorage, so it survives sign-up, the magic-link round trip
// (in the same browser) and a reload, and works signed out. It holds only
// slugs and edition ids - names, prices and whether an item can be bought
// online or has to be requested are looked up fresh on the cart page, so
// nothing here can go stale or be trusted for a price.
export interface CartItem {
  slug: string
  editions: string[]
}

const STORAGE_KEY = 'rg-cart-v1'

function load(): CartItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && typeof item.slug === 'string')
      .map((item) => ({
        slug: item.slug,
        editions:
          Array.isArray(item.editions) && item.editions.length
            ? item.editions.filter((e: unknown) => typeof e === 'string')
            : [CURRENT_EDITION_ID],
      }))
  } catch {
    return []
  }
}

const items = ref<CartItem[]>(typeof localStorage === 'undefined' ? [] : load())

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items.value))
}

// Another tab changed the cart.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) items.value = load()
  })
}

export function useCart() {
  // Adding an item already in the cart replaces its editions.
  function add(slug: string, editions: string[] = [CURRENT_EDITION_ID]) {
    const next = items.value.filter((item) => item.slug !== slug)
    next.push({ slug, editions: [...editions] })
    items.value = next
    save()
  }

  // Changes the editions of items already in the cart, keeping their place
  // in it (add() would move each one to the end, so the cart's rows would
  // reorder under the pointer while editions are being picked).
  function setEditions(slugs: string | string[], editions: string[]) {
    const change = new Set(Array.isArray(slugs) ? slugs : [slugs])
    items.value = items.value.map((item) =>
      change.has(item.slug) ? { slug: item.slug, editions: [...editions] } : item,
    )
    save()
  }

  function remove(slugs: string | string[]) {
    const drop = new Set(Array.isArray(slugs) ? slugs : [slugs])
    items.value = items.value.filter((item) => !drop.has(item.slug))
    save()
  }

  function has(slug: string) {
    return items.value.some((item) => item.slug === slug)
  }

  return {
    items,
    count: computed(() => items.value.length),
    add,
    setEditions,
    remove,
    has,
  }
}
