<script setup lang="ts">
// A "More info" link under an item on Publications that opens its longer
// description (content/productInfo.ts) in a modal dialog. Native <dialog>:
// it traps focus, closes on Escape and returns focus to the link by itself.
import { onBeforeUnmount, ref } from 'vue'
import type { ProductInfo } from '../content/productInfo'

const props = defineProps<{
  info: ProductInfo
  // The item's full name, shown above the title and read to screen readers.
  name: string
}>()

const dialog = ref<HTMLDialogElement | null>(null)
const titleId = `product-info-${Math.random().toString(36).slice(2, 9)}`

function open() {
  dialog.value?.showModal()
  document.documentElement.classList.add('product-info-open')
}

function close() {
  dialog.value?.close()
}

function onClose() {
  document.documentElement.classList.remove('product-info-open')
}

// A click on the backdrop lands on the <dialog> itself (the panel inside
// covers the rest), so that closes it too.
function onDialogClick(event: MouseEvent) {
  if (event.target === dialog.value) close()
}

onBeforeUnmount(onClose)
</script>

<template>
  <button
    type="button"
    class="product-info-button"
    :aria-label="`More info about ${props.name}`"
    @click="open"
  >
    <span class="product-info-icon" aria-hidden="true">i</span>
    More info
  </button>

  <Teleport to="body">
    <dialog
      ref="dialog"
      class="product-info-dialog"
      :aria-labelledby="titleId"
      @click="onDialogClick"
      @close="onClose"
    >
      <div class="product-info-panel">
        <button type="button" class="product-info-close" aria-label="Close" @click="close">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
        <p class="product-info-eyebrow">{{ props.name }}</p>
        <h2 :id="titleId" class="product-info-title">{{ props.info.title }}</h2>
        <p v-for="(paragraph, i) in props.info.paragraphs" :key="i" class="product-info-text">
          <strong v-if="paragraph.lead">{{ paragraph.lead }}</strong>
          {{ paragraph.text }}
        </p>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.product-info-button {
  /* Quiet: a small soft-grey link in sentence case, so it sits back
     behind the item's name, price and cart; it warms to the accent and
     underlines on hover. */
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  align-self: flex-start;
  margin-top: 0.1rem;
  padding: 0.15rem 0;
  border: 0;
  background: none;
  color: var(--color-text-soft);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.8rem;
  font-weight: 400;
  text-decoration: underline;
  text-decoration-color: transparent;
  text-underline-offset: 0.2em;
  cursor: pointer;
  transition:
    color 160ms ease,
    text-decoration-color 160ms ease;
}

.product-info-icon {
  display: inline-grid;
  place-items: center;
  width: 0.95rem;
  height: 0.95rem;
  border: 1px solid color-mix(in srgb, currentColor 60%, transparent);
  border-radius: 50%;
  font-family: var(--font-serif);
  font-size: 0.62rem;
  font-style: italic;
  line-height: 1;
  transition:
    border-color 160ms ease,
    color 160ms ease;
}

.product-info-button:hover,
.product-info-button:focus-visible {
  color: var(--color-terracotta);
  text-decoration-color: currentColor;
}

.product-info-button:hover .product-info-icon,
.product-info-button:focus-visible .product-info-icon {
  border-color: currentColor;
}

.product-info-dialog {
  width: min(40rem, calc(100vw - 2rem));
  max-height: min(85vh, 48rem);
  padding: 0;
  border: 0;
  border: 1px solid color-mix(in srgb, var(--color-surface) 55%, transparent);
  border-top: 3px solid var(--color-terracotta);
  /* Frosted glass: paper, a little see-through, over a blur of the page. */
  background: color-mix(in srgb, var(--color-paper) 74%, transparent);
  -webkit-backdrop-filter: blur(18px) saturate(1.15);
  backdrop-filter: blur(18px) saturate(1.15);
  color: var(--color-ink);
  box-shadow:
    0 24px 60px rgba(23, 33, 31, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.6);
}

/* A lighter dim and only a touch of blur, so the card's own frost is what
   reads as glass. */
.product-info-dialog::backdrop {
  background: rgba(23, 33, 31, 0.28);
  -webkit-backdrop-filter: blur(1.5px);
  backdrop-filter: blur(1.5px);
}

/* No backdrop-filter support: fall back to solid paper so text stays easy
   to read. */
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .product-info-dialog {
    background: var(--color-paper);
  }
}

.product-info-dialog[open] {
  animation: product-info-in 260ms cubic-bezier(0.22, 0.61, 0.36, 1);
}

.product-info-dialog[open]::backdrop {
  animation: product-info-fade 260ms ease;
}

@keyframes product-info-in {
  from {
    opacity: 0;
    transform: translateY(0.75rem) scale(0.98);
  }
}

@keyframes product-info-fade {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .product-info-dialog[open],
  .product-info-dialog[open]::backdrop {
    animation: none;
  }
}

.product-info-panel {
  position: relative;
  padding: 2.25rem 2.5rem 2.5rem;
}

.product-info-close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--color-moss);
  cursor: pointer;
}

.product-info-close:hover,
.product-info-close:focus-visible {
  background: color-mix(in srgb, var(--color-indigo) 8%, transparent);
  color: var(--color-indigo);
}

.product-info-close svg {
  width: 1rem;
  height: 1rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
}

.product-info-eyebrow {
  margin: 0 2.5rem 0.4rem 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.product-info-title {
  margin: 0 0 1.25rem;
  font-size: 1.6rem;
  line-height: 1.25;
}

.product-info-title::after {
  display: none;
}

.product-info-text {
  margin: 0 0 0.9rem;
  font-size: 0.98rem;
  line-height: 1.65;
}

.product-info-text:last-child {
  margin-bottom: 0;
}

.product-info-text strong {
  color: var(--color-indigo);
}

@media (max-width: 640px) {
  .product-info-panel {
    padding: 2rem 1.5rem 2rem;
  }

  .product-info-title {
    font-size: 1.35rem;
  }
}
</style>

<style>
/* The page behind an open dialog doesn't scroll. */
html.product-info-open {
  overflow: hidden;
}
</style>
