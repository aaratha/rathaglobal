<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

// A small round button in the corner once the page has been scrolled a
// screen or so, back up to the masthead. It steps aside while anything
// marked data-fills-screen covers the whole window (the Publications
// board while it's pinned), whose own controls sit in that corner.
const visible = ref(false)
let frame = 0

function update() {
  frame = 0
  const vh = window.innerHeight
  const covered = Array.from(document.querySelectorAll('[data-fills-screen]')).some((el) => {
    const r = el.getBoundingClientRect()
    return r.top <= 1 && r.bottom >= vh - 1
  })
  visible.value = window.scrollY > vh * 0.9 && !covered
}

function onScroll() {
  if (!frame) frame = requestAnimationFrame(update)
}

function toTop() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' })
}

onMounted(() => {
  update()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
})

onUnmounted(() => {
  cancelAnimationFrame(frame)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
})
</script>

<template>
  <button
    type="button"
    class="back-to-top"
    :class="{ 'back-to-top-visible': visible }"
    :tabindex="visible ? 0 : -1"
    :aria-hidden="!visible"
    aria-label="Back to top"
    @click="toTop"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
    </svg>
  </button>
</template>

<style scoped>
.back-to-top {
  position: fixed;
  right: max(1.25rem, env(safe-area-inset-right));
  bottom: max(1.25rem, env(safe-area-inset-bottom));
  z-index: 30;
  display: grid;
  place-items: center;
  width: 2.9rem;
  height: 2.9rem;
  padding: 0;
  border: 1px solid rgba(168, 137, 88, 0.45);
  border-radius: 50%;
  background: var(--color-paper);
  color: var(--color-indigo);
  box-shadow: 0 6px 18px rgba(23, 33, 31, 0.12);
  cursor: pointer;
  opacity: 0;
  transform: translateY(0.75rem);
  pointer-events: none;
  transition:
    opacity 240ms ease,
    transform 240ms ease,
    background-color 180ms ease,
    color 180ms ease;
}

.back-to-top-visible {
  opacity: 1;
  transform: none;
  pointer-events: auto;
}

.back-to-top:hover,
.back-to-top:focus-visible {
  background: var(--color-indigo);
  color: var(--color-paper);
}

.back-to-top:focus-visible {
  outline: 2px solid var(--color-indigo);
  outline-offset: 2px;
}

.back-to-top svg {
  width: 1.3rem;
  height: 1.3rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (prefers-reduced-motion: reduce) {
  .back-to-top {
    transition: none;
  }
}
</style>
