<script setup lang="ts">
// A small note in the corner, shown when the theme toggle switches to the
// dark theme, in case that was a slip: it says so, offers the way back,
// and closes with its ×. Once only per switch; a returning visitor who
// chose the dark theme isn't told again.
import { watch } from 'vue'
import {
  DARK_THEME_ID,
  DEFAULT_THEME_ID,
  applyTheme,
  currentThemeId,
  darkNoticeOpen,
} from '../lib/themes'

function switchBack() {
  applyTheme(DEFAULT_THEME_ID)
  darkNoticeOpen.value = false
}

// Back to the default by any route (the toggle, the dev picker): nothing
// left to say.
watch(currentThemeId, (id) => {
  if (id !== DARK_THEME_ID) darkNoticeOpen.value = false
})
</script>

<template>
  <Transition name="theme-notice">
    <div v-if="darkNoticeOpen" class="theme-notice" role="status">
      <p class="theme-notice-text">
        You&rsquo;re viewing the dark theme.
        <button type="button" class="theme-notice-back" @click="switchBack">
          Switch Back to Light
        </button>
      </p>
      <button
        type="button"
        class="theme-notice-close"
        aria-label="Close"
        @click="darkNoticeOpen = false"
      >
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.4" />
        </svg>
      </button>
    </div>
  </Transition>
</template>

<style scoped>
/* In the site's own style: square, the raised surface colour with a
   terracotta rule along the top, near the toggle in the top right. Fixed,
   so it stays in view as the page scrolls. */
.theme-notice {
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
  border-top: 3px solid var(--color-terracotta);
  background: var(--color-surface);
  color: var(--color-ink);
  font-size: 0.92rem;
  line-height: 1.45;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.theme-notice-text {
  flex: 1;
  margin: 0;
}

.theme-notice-back {
  display: inline;
  margin: 0.15rem 0 0;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-terracotta);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.theme-notice-back:hover,
.theme-notice-back:focus-visible {
  text-decoration: underline;
}

.theme-notice-close {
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

.theme-notice-close:hover,
.theme-notice-close:focus-visible {
  color: var(--color-ink);
}

.theme-notice-enter-active,
.theme-notice-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.theme-notice-enter-from,
.theme-notice-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .theme-notice-enter-active,
  .theme-notice-leave-active {
    transition: none;
  }
}
</style>
