<script setup lang="ts">
// The live site's theme switch: a small, faint half-moon beside LOG IN
// that swaps between the default palette and "Cloudy night", a dark, low
// contrast one (lib/themes.ts). Deliberately quiet: barely there until
// hovered or focused. The choice is remembered in this browser.
import { computed } from 'vue'
import {
  DARK_THEME_ID,
  DEFAULT_THEME_ID,
  applyTheme,
  currentThemeId,
  darkNoticeOpen,
} from '../lib/themes'

const isDark = computed(() => currentThemeId.value === DARK_THEME_ID)
const label = computed(() =>
  isDark.value ? 'Switch to the light theme' : 'Switch to the dark theme',
)

function toggle() {
  const toDark = !isDark.value
  applyTheme(toDark ? DARK_THEME_ID : DEFAULT_THEME_ID)
  // Say so when it goes dark, in case the click was a slip.
  darkNoticeOpen.value = toDark
}
</script>

<template>
  <button
    type="button"
    class="theme-toggle"
    :aria-label="label"
    :aria-pressed="isDark"
    :title="label"
    @click="toggle"
  >
    <!-- A circle, half filled: the same mark either way, so it never
         draws the eye by changing. -->
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.25" />
      <path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor" />
    </svg>
  </button>
</template>

<style scoped>
.theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  padding: 0;
  border: none;
  background: none;
  color: var(--color-ink);
  opacity: 0.12;
  cursor: pointer;
  transition: opacity 0.2s ease;
}

.theme-toggle:hover,
.theme-toggle:focus-visible {
  opacity: 0.85;
}

.theme-toggle:focus-visible {
  outline: 1px solid var(--color-terracotta);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .theme-toggle {
    transition: none;
  }
}
</style>
