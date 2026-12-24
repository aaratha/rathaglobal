<script setup lang="ts">
// Development only (App.vue loads it behind import.meta.env.DEV, so it
// never ships): a small floating picker that swaps the site's whole palette
// to preview other directions on every page. The palettes themselves are in
// lib/themes.ts, shared with the live site's theme toggle.
import { ref } from 'vue'
import { THEMES, applyTheme, currentThemeId as current } from '../lib/themes'

const open = ref(false)
</script>

<template>
  <div class="dev-theme" :class="{ 'dev-theme-open': open }">
    <button
      type="button"
      class="dev-theme-toggle"
      :aria-expanded="open"
      aria-controls="dev-theme-list"
      @click="open = !open"
    >
      <span class="dev-theme-dot" aria-hidden="true" />
      Theme<span class="dev-theme-tag">dev</span>
    </button>
    <ul v-show="open" id="dev-theme-list" class="dev-theme-list">
      <li v-for="theme in THEMES" :key="theme.id">
        <button
          type="button"
          class="dev-theme-option"
          :class="{ 'dev-theme-option-current': current === theme.id }"
          :aria-pressed="current === theme.id"
          @click="applyTheme(theme.id)"
        >
          <span class="dev-theme-swatches" aria-hidden="true">
            <span :style="{ background: theme.paper }" />
            <span :style="{ background: theme.band2 }" />
            <span :style="{ background: theme.primary }" />
            <span :style="{ background: theme.accent }" />
            <span :style="{ background: theme.third }" />
          </span>
          <span class="dev-theme-text">
            <span class="dev-theme-name">{{ theme.name }}</span>
            <span class="dev-theme-note">{{ theme.note }}</span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.dev-theme {
  position: fixed;
  left: 1rem;
  bottom: 1rem;
  z-index: 1000;
  font-family: 'Helvetica Neue', Arial, sans-serif;
}

.dev-theme-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.85rem;
  border: 1px solid rgba(23, 33, 31, 0.2);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.85);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  box-shadow: 0 4px 14px rgba(23, 33, 31, 0.12);
  color: #17211f;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
}

.dev-theme-dot {
  width: 0.8rem;
  height: 0.8rem;
  border-radius: 50%;
  background: conic-gradient(
    var(--color-indigo) 0 33%,
    var(--color-terracotta) 0 66%,
    var(--color-paper) 0 100%
  );
  box-shadow: inset 0 0 0 1px rgba(23, 33, 31, 0.25);
}

.dev-theme-tag {
  padding: 0.05rem 0.35rem;
  border-radius: 4px;
  background: #b85c45;
  color: #fff;
  font-size: 0.62rem;
  text-transform: uppercase;
}

.dev-theme-list {
  position: absolute;
  left: 0;
  bottom: calc(100% + 0.5rem);
  width: 22rem;
  margin: 0;
  padding: 0.4rem;
  list-style: none;
  border: 1px solid rgba(23, 33, 31, 0.15);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.92);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  box-shadow: 0 12px 32px rgba(23, 33, 31, 0.18);
}

.dev-theme-option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.55rem 0.6rem;
  border: 0;
  border-radius: 7px;
  background: none;
  color: #17211f;
  text-align: left;
  cursor: pointer;
}

.dev-theme-option:hover,
.dev-theme-option:focus-visible {
  background: rgba(23, 33, 31, 0.06);
}

.dev-theme-option-current {
  background: rgba(184, 92, 69, 0.1);
}

.dev-theme-swatches {
  display: flex;
  flex-shrink: 0;
  overflow: hidden;
  border-radius: 5px;
  box-shadow: inset 0 0 0 1px rgba(23, 33, 31, 0.2);
}

.dev-theme-swatches span {
  width: 0.8rem;
  height: 2rem;
}

.dev-theme-text {
  display: flex;
  flex-direction: column;
  gap: 0.1rem;
}

.dev-theme-name {
  font-size: 0.85rem;
  font-weight: 700;
}

.dev-theme-note {
  color: #5b6460;
  font-size: 0.72rem;
  line-height: 1.3;
}
</style>
