<script setup lang="ts">
// Add an item to the cart or take it out again, in one small control:
// a plus that turns into a check once it's in, and into a cross while
// hovered or focused (so it's clear another click removes it).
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
    @click="onClick"
    @mouseleave="fresh = false"
    @blur="fresh = false"
  >
    <span class="cart-toggle-icon" aria-hidden="true">
      <svg viewBox="0 0 16 16" class="cart-toggle-plus">
        <path d="M8 3v10M3 8h10" />
      </svg>
      <svg viewBox="0 0 16 16" class="cart-toggle-check">
        <path d="M3.5 8.5l3 3 6-7" />
      </svg>
      <svg viewBox="0 0 16 16" class="cart-toggle-cross">
        <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
      </svg>
    </span>
    <span class="cart-toggle-label" aria-hidden="true">{{ inCart ? 'In cart' : 'Cart' }}</span>
  </button>
</template>

<style scoped>
.cart-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  align-self: flex-start;
  padding: 0.3rem 0.1rem;
  border: 0;
  background: none;
  color: var(--color-terracotta);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  cursor: pointer;
}

.cart-toggle-icon {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: 1.6rem;
  height: 1.6rem;
  border: 1.5px solid currentColor;
  border-radius: 50%;
  transition:
    background-color 220ms ease,
    color 220ms ease,
    transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

.cart-toggle-icon svg {
  position: absolute;
  width: 0.85rem;
  height: 0.85rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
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

/* In the cart: a filled circle with a check. */
.cart-toggle-in {
  color: var(--color-moss);
}

.cart-toggle-in .cart-toggle-icon {
  background: var(--color-moss);
}

.cart-toggle-in .cart-toggle-plus {
  opacity: 0;
  transform: scale(0.4) rotate(90deg);
}

.cart-toggle-in .cart-toggle-check {
  opacity: 1;
  transform: none;
  stroke: var(--color-paper);
}

/* Hovered or keyboard-focused while in the cart: the check gives way
   to a cross. Hover only where it's real, so a tap on a phone doesn't
   leave the cross showing. */
.cart-toggle-in:focus-visible .cart-toggle-check {
  opacity: 0;
  transform: scale(0.4) rotate(45deg);
}

.cart-toggle-in:focus-visible .cart-toggle-cross {
  opacity: 1;
  transform: none;
  stroke: var(--color-paper);
}

.cart-toggle-in:focus-visible {
  color: var(--color-terracotta);
}

.cart-toggle-in:focus-visible .cart-toggle-icon {
  background: var(--color-terracotta);
}

@media (hover: hover) {
  .cart-toggle:hover .cart-toggle-icon {
    transform: scale(1.08);
  }
  .cart-toggle-in:not(.cart-toggle-fresh):hover .cart-toggle-check {
    opacity: 0;
    transform: scale(0.4) rotate(45deg);
  }

  .cart-toggle-in:not(.cart-toggle-fresh):hover .cart-toggle-cross {
    opacity: 1;
    transform: none;
    stroke: var(--color-paper);
  }

  .cart-toggle-in:not(.cart-toggle-fresh):hover {
    color: var(--color-terracotta);
  }

  .cart-toggle-in:not(.cart-toggle-fresh):hover .cart-toggle-icon {
    background: var(--color-terracotta);
  }
}

@media (prefers-reduced-motion: reduce) {
  .cart-toggle-icon,
  .cart-toggle-icon svg {
    transition: none;
  }
}
</style>
