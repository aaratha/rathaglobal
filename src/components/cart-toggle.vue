<script setup lang="ts">
// Add an item to the cart or take it out again, in one small control: a
// cart icon with a small badge, a plus that turns into a check once it's
// in, and into a cross while hovered or focused (so it's clear another
// click removes it). The button's name says what it does.
import { ref } from 'vue'

defineProps<{
  inCart: boolean
  // The item's name, for screen readers ("Add <name> to cart").
  name: string
}>()

const emit = defineEmits<{ toggle: [] }>()

// Just clicked: keep showing the check (not the hover cross) until the
// pointer leaves, so adding an item doesn't look like it offers removal.
const fresh = ref(false)

function onClick() {
  fresh.value = true
  emit('toggle')
}
</script>

<template>
  <button
    type="button"
    class="cart-toggle"
    :class="{ 'cart-toggle-in': inCart, 'cart-toggle-fresh': fresh }"
    :aria-pressed="inCart"
    :aria-label="inCart ? `Remove ${name} from cart` : `Add ${name} to cart`"
    :title="inCart ? 'In Cart' : 'Add to Cart'"
    @click="onClick"
    @mouseleave="fresh = false"
    @blur="fresh = false"
  >
    <svg class="cart-toggle-cart" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.5 3.5h2.6l2.3 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1l1.7-6.8H6.3" />
      <circle cx="9.5" cy="20" r="1.4" />
      <circle cx="17" cy="20" r="1.4" />
    </svg>
    <span class="cart-toggle-badge" aria-hidden="true">
      <svg viewBox="0 0 16 16" class="cart-toggle-plus">
        <path d="M8 4v8M4 8h8" />
      </svg>
      <svg viewBox="0 0 16 16" class="cart-toggle-check">
        <path d="M4 8.5l2.6 2.6L12 5.5" />
      </svg>
      <svg viewBox="0 0 16 16" class="cart-toggle-cross">
        <path d="M5 5l6 6M11 5l-6 6" />
      </svg>
    </span>
    <span v-if="inCart" class="cart-toggle-note" aria-hidden="true">Added to Cart</span>
  </button>
</template>

<style scoped>
.cart-toggle {
  position: relative;
  display: inline-grid;
  place-items: center;
  align-self: flex-start;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border: 0;
  border-radius: 0.55rem;
  background: transparent;
  color: var(--color-terracotta);
  cursor: pointer;
  transition:
    color 220ms ease,
    background-color 220ms ease;
}

/* The cart and its badge together lean up and to the right (the badge
   sits off the cart's corner), so both move down and left a little to sit
   centred in the button and on its in-cart square. `translate`, not
   `transform`, so the hover scale still applies. */
.cart-toggle-cart,
.cart-toggle-badge {
  translate: -2.5px 2.5px;
}

.cart-toggle-cart {
  width: 1.45rem;
  height: 1.45rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* The small badge at the cart's top right, holding the plus, check or
   cross. */
.cart-toggle-badge {
  position: absolute;
  top: 0.15rem;
  right: 0.1rem;
  display: grid;
  place-items: center;
  width: 0.8rem;
  height: 0.8rem;
  border-radius: 50%;
  background: currentColor;
  transition:
    background-color 220ms ease,
    transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

.cart-toggle-badge svg {
  position: absolute;
  width: 0.6rem;
  height: 0.6rem;
  fill: none;
  stroke: var(--color-on-accent);
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition:
    opacity 200ms ease,
    transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

.cart-toggle-check,
.cart-toggle-cross {
  opacity: 0;
  transform: scale(0.4) rotate(-45deg);
}

.cart-toggle:focus-visible {
  outline: 2px solid var(--color-indigo);
  outline-offset: 2px;
}

/* A small light note under the icon while the item is in the cart. Set
   off the button's foot, so it takes no room in the row. */
.cart-toggle-note {
  position: absolute;
  top: calc(100% + 0.2rem);
  left: 50%;
  translate: -50% 0;
  color: var(--color-text-soft);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.68rem;
  font-weight: 400;
  line-height: 1;
  letter-spacing: 0.01em;
  white-space: nowrap;
  pointer-events: none;
  animation: cart-toggle-note-in 220ms ease;
}

@keyframes cart-toggle-note-in {
  from {
    opacity: 0;
    translate: -50% -3px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cart-toggle-note {
    animation: none;
  }
}

/* In the cart: moss, with a check in the badge, on a rounded square of
   its own colour (which follows it to terracotta on the hover cross). */
.cart-toggle-in {
  color: var(--color-moss);
  background: color-mix(in srgb, currentColor 14%, transparent);
}

.cart-toggle-in .cart-toggle-plus {
  opacity: 0;
  transform: scale(0.4) rotate(90deg);
}

.cart-toggle-in .cart-toggle-check {
  opacity: 1;
  transform: none;
}

/* Hovered or keyboard-focused while in the cart: the check gives way
   to a cross. Hover only where it's real, so a tap on a phone doesn't
   leave the cross showing. */
.cart-toggle-in:focus-visible {
  color: var(--color-terracotta);
}

.cart-toggle-in:focus-visible .cart-toggle-check {
  opacity: 0;
  transform: scale(0.4) rotate(45deg);
}

.cart-toggle-in:focus-visible .cart-toggle-cross {
  opacity: 1;
  transform: none;
}

@media (hover: hover) {
  .cart-toggle:hover .cart-toggle-cart {
    transform: scale(1.06);
  }

  .cart-toggle:hover .cart-toggle-badge {
    transform: scale(1.12);
  }

  .cart-toggle-in:not(.cart-toggle-fresh):hover {
    color: var(--color-terracotta);
  }

  .cart-toggle-in:not(.cart-toggle-fresh):hover .cart-toggle-check {
    opacity: 0;
    transform: scale(0.4) rotate(45deg);
  }

  .cart-toggle-in:not(.cart-toggle-fresh):hover .cart-toggle-cross {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cart-toggle,
  .cart-toggle-cart,
  .cart-toggle-badge,
  .cart-toggle-badge svg {
    transition: none;
  }
}
</style>
