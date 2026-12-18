<script setup lang="ts">
// Development only (App.vue loads it behind import.meta.env.DEV, so it
// never ships): a small floating picker that swaps the site's whole palette
// (the custom properties at the top of App.vue) to preview other
// directions on every page. Each theme sets a page colour, a raised
// surface and two bands; three primaries with a deeper step each; and the
// text, label and rule colours that go with them. Dark themes also set
// data-theme-mode="dark" on <html>, which turns the black logo light.
// The choice is remembered in this browser only.
import { onMounted, ref } from 'vue'

interface Palette {
  paper: string
  surface: string
  band1: string
  band2: string
  ink: string
  soft: string
  muted: string
  primary: string
  primaryDeep: string
  accent: string
  accentDeep: string
  third: string
  onAccent: string
  rule: string
}

interface Theme extends Palette {
  id: string
  name: string
  note: string
  dark?: boolean
}

const THEMES: Theme[] = [
  {
    id: 'original',
    name: 'Original',
    note: 'Paper, navy and terracotta; bands in the live news cards’ cool grey (default)',
    paper: '#f3efe6',
    surface: '#faf8f3',
    band1: '#e9e6df',
    band2: '#dedcd5',
    ink: '#17211f',
    soft: '#4a5551',
    muted: '#66735a',
    primary: '#243b53',
    primaryDeep: '#1a2d40',
    accent: '#b85c45',
    accentDeep: '#a24e38',
    third: '#d39a3a',
    onAccent: '#f3efe6',
    rule: '#a88958',
  },
  {
    id: 'broadsheet',
    name: 'Broadsheet',
    note: 'High contrast: white, black type, a signal red and a yellow',
    paper: '#ffffff',
    surface: '#ffffff',
    band1: '#f0f0ee',
    band2: '#e2e2de',
    ink: '#0a0a0a',
    soft: '#2e2e2e',
    muted: '#5a5a5a',
    primary: '#0a0a0a',
    primaryDeep: '#000000',
    accent: '#c8102e',
    accentDeep: '#9e0b23',
    third: '#f2b705',
    onAccent: '#ffffff',
    rule: '#0a0a0a',
  },
  {
    id: 'malachite',
    name: 'Malachite',
    note: 'Deep bottle green, burnt orange and old gold on a pale sage',
    paper: '#f1f2ec',
    surface: '#fafbf7',
    band1: '#e1e8df',
    band2: '#cddbcf',
    ink: '#0f1f19',
    soft: '#3b4c44',
    muted: '#5b6f63',
    primary: '#0d4a3a',
    primaryDeep: '#08362a',
    accent: '#c2551c',
    accentDeep: '#9f4415',
    third: '#b8902a',
    onAccent: '#fbf8f1',
    rule: '#6f8a6f',
  },
  {
    id: 'oxblood',
    name: 'Oxblood & teal',
    note: 'Oxblood headings, a deep teal for actions, ochre highlights on a rosy cream',
    paper: '#f6efe8',
    surface: '#fdf9f5',
    band1: '#efe1d9',
    band2: '#e4cdc2',
    ink: '#24151a',
    soft: '#594449',
    muted: '#7d665e',
    primary: '#5c1a28',
    primaryDeep: '#43111c',
    accent: '#0f6b71',
    accentDeep: '#0a5257',
    third: '#d4952a',
    onAccent: '#fdf9f5',
    rule: '#a2786a',
  },
  {
    id: 'night',
    name: 'Night edition',
    note: 'Dark: charcoal blue, cream headings, coral actions, amber highlights',
    dark: true,
    paper: '#12181e',
    surface: '#1a2229',
    band1: '#1c2530',
    band2: '#27323e',
    ink: '#e9e3d7',
    soft: '#b3b8b5',
    muted: '#93a38c',
    primary: '#efdfbe',
    primaryDeep: '#f8eedb',
    accent: '#ee8a68',
    accentDeep: '#f6a689',
    third: '#e8b54e',
    onAccent: '#12181e',
    rule: '#8b7b5e',
  },
  {
    id: 'signal',
    name: 'Midnight signal',
    note: 'Dark and high contrast: near black, white type, amber actions, cyan highlights',
    dark: true,
    paper: '#0b0b0d',
    surface: '#151518',
    band1: '#161619',
    band2: '#212127',
    ink: '#ffffff',
    soft: '#d6d6dc',
    muted: '#a9a9b6',
    primary: '#ffffff',
    primaryDeep: '#ffffff',
    accent: '#ffb627',
    accentDeep: '#ffcb61',
    third: '#4cc9f0',
    onAccent: '#0b0b0d',
    rule: '#7a7a8c',
  },
]

// Which custom property each palette entry sets.
const PROPERTIES: Record<keyof Palette, string> = {
  paper: '--color-paper',
  surface: '--color-surface',
  band1: '--band-1',
  band2: '--band-2',
  ink: '--color-ink',
  soft: '--color-text-soft',
  muted: '--color-moss',
  primary: '--color-indigo',
  primaryDeep: '--color-indigo-deep',
  accent: '--color-terracotta',
  accentDeep: '--color-terracotta-deep',
  third: '--color-saffron',
  onAccent: '--color-on-accent',
  rule: '--rule-base',
}

const STORAGE_KEY = 'dev-theme'
const current = ref(THEMES[0]!.id)
const open = ref(false)

function apply(theme: Theme) {
  const root = document.documentElement
  for (const [key, property] of Object.entries(PROPERTIES)) {
    root.style.setProperty(property, theme[key as keyof Palette])
  }
  // The secondary tones follow the rule colour and the third primary.
  root.style.setProperty('--color-brass', theme.rule)
  root.style.setProperty('--color-muted-rose', theme.third)
  if (theme.dark) root.dataset.themeMode = 'dark'
  else delete root.dataset.themeMode
  root.style.colorScheme = theme.dark ? 'dark' : 'light'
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
