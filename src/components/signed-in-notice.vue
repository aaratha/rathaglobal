<script setup lang="ts">
// The note in the corner after a sign-in link is used: "You're now signed
// in as …", with an × to close it. It goes by itself after 30 seconds,
// with the countdown held while the pointer or keyboard focus is on it, so
// nobody loses it mid-read. Same look as the dark-theme note
// (theme-notice.vue).
import { onUnmounted, ref, watch } from 'vue'
import { signedInNotice } from '../lib/signedInNotice'

const SHOW_FOR_MS = 30_000

let timer: ReturnType<typeof setTimeout> | null = null
const held = ref(false)

function close() {
  signedInNotice.value = null
}

function stopTimer() {
  if (timer) clearTimeout(timer)
  timer = null
}

function startTimer() {
  stopTimer()
  if (signedInNotice.value && !held.value) timer = setTimeout(close, SHOW_FOR_MS)
}

function hold(on: boolean) {
  held.value = on
  if (on) stopTimer()
  else startTimer()
}

watch(signedInNotice, (notice) => (notice ? startTimer() : stopTimer()), { immediate: true })
onUnmounted(stopTimer)
</script>

<template>
  <Transition name="signed-in-notice">
    <div
      v-if="signedInNotice"
      class="signed-in-notice"
      role="status"
      @mouseenter="hold(true)"
      @mouseleave="hold(false)"
      @focusin="hold(true)"
      @focusout="hold(false)"
    >
      <p class="signed-in-notice-text">
        You&rsquo;re now signed in<template v-if="signedInNotice.email">
          as <strong class="signed-in-notice-email">{{ signedInNotice.email }}</strong></template
        >.
      </p>
      <button type="button" class="signed-in-notice-close" aria-label="Close" @click="close">
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.4" />
        </svg>
      </button>
    </div>
  </Transition>
</template>

<style scoped>
/* Square, the raised surface colour with a moss rule along the top (the
   dark-theme note's terracotta is for "check this"; this is just news),
   fixed in the top right. */
.signed-in-notice {
  position: fixed;
  top: max(1rem, env(safe-area-inset-top));
  right: max(1.25rem, env(safe-area-inset-right));
  z-index: 40;
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  width: min(22rem, calc(100vw - 2.5rem));
  padding: 0.85rem 0.6rem 0.9rem 1.1rem;
  border: 1px solid var(--rule);
  border-top: 3px solid var(--color-moss);
  background: var(--color-surface);
  color: var(--color-ink);
  font-size: 0.92rem;
  line-height: 1.45;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.signed-in-notice-text {
  flex: 1;
  min-width: 0;
  margin: 0;
}

.signed-in-notice-email {
  overflow-wrap: anywhere;
}

.signed-in-notice-close {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  margin-top: -0.2rem;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-text-soft);
  cursor: pointer;
}

.signed-in-notice-close:hover,
.signed-in-notice-close:focus-visible {
  color: var(--color-ink);
}

.signed-in-notice-enter-active,
.signed-in-notice-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.signed-in-notice-enter-from,
.signed-in-notice-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .signed-in-notice-enter-active,
  .signed-in-notice-leave-active {
    transition: none;
  }
}
</style>
