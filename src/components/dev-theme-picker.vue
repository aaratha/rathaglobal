<script setup lang="ts">
// Development only (App.vue loads it behind import.meta.env.DEV, so it
// never ships): a small floating picker that swaps the site's paper and its
// two band tints to preview other palettes on every page. Each palette is
// built from the site's own colours (paper, ink, indigo, terracotta,
// saffron, moss, brass), so type and buttons keep working on all of them.
// The choice is remembered in this browser only.
import { onMounted, ref } from 'vue'

interface Theme {
  id: string
  name: string
  note: string
  paper: string
  band1: string
  band2: string
}

const THEMES: Theme[] = [
  {
    id: 'banner',
    name: 'Banner blush',
    note: "The live site's news-banner tone, and a deeper step (the default)",
    paper: '#f3efe6',
    band1: '#eee3d9',
    band2: '#e5d4c6',
  },
  {
    id: 'stone',
    name: 'Stone',
    note: 'Warm stone, a step and two darker than the paper',
    paper: '#f3efe6',
    band1: '#e9e2d5',
    band2: '#dccfba',
  },
  {
    id: 'sandstone',
    name: 'Sandstone',
    note: 'Saffron-leaning sand, the boldest warm option',
    paper: '#f3efe6',
    band1: '#ebdfc9',
    band2: '#dcc8a6',
  },
  {
    id: 'sage-linen',
    name: 'Sage & linen',
    note: 'Moss-derived greens on a lighter linen',
    paper: '#f2f0e8',
    band1: '#e1e5d6',
    band2: '#ccd4bc',
  },
  {
    id: 'harbour',
    name: 'Harbour',
    note: 'Indigo-derived blue-greys on a cooler paper',
    paper: '#f1f0ec',
    band1: '#dfe4e8',
    band2: '#c9d3db',
  },
]

const STORAGE_KEY = 'dev-theme'
const current = ref(THEMES[0]!.id)
const open = ref(false)

function apply(theme: Theme) {
  const root = document.documentElement.style
  root.setProperty('--color-paper', theme.paper)
  root.setProperty('--band-1', theme.band1)
  root.setProperty('--band-2', theme.band2)
  current.value = theme.id
  localStorage.setItem(STORAGE_KEY, theme.id)
}

onMounted(() => {
  const saved = THEMES.find((t) => t.id === localStorage.getItem(STORAGE_KEY))
  if (saved) apply(saved)
})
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
          @click="apply(theme)"
        >
          <span class="dev-theme-swatches" aria-hidden="true">
            <span :style="{ background: theme.paper }" />
            <span :style="{ background: theme.band1 }" />
            <span :style="{ background: theme.band2 }" />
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
  color: var(--color-ink);
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  cursor: pointer;
}

.dev-theme-dot {
  width: 0.8rem;
  height: 0.8rem;
  border-radius: 50%;
  background: conic-gradient(var(--band-2) 0 50%, var(--band-1) 0 100%);
  box-shadow: inset 0 0 0 1px rgba(23, 33, 31, 0.25);
}

.dev-theme-tag {
  padding: 0.05rem 0.35rem;
  border-radius: 4px;
  background: var(--color-terracotta);
  color: #fff;
  font-size: 0.62rem;
  text-transform: uppercase;
}

.dev-theme-list {
  position: absolute;
  left: 0;
  bottom: calc(100% + 0.5rem);
  width: 19rem;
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
  color: var(--color-ink);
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
  width: 1.1rem;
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
