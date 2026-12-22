// The site's palettes: each sets the custom properties at the top of
// App.vue. Two can be chosen on the live site (the footer's theme toggle:
// the default and "Cloudy night"); the development theme picker previews
// all of them. Dark themes also set data-theme-mode="dark" on <html>,
// which turns the black logo light and gives the home hero its dark look.
// The choice is remembered in this browser only.
import { ref } from 'vue'

export interface Palette {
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

export interface Theme extends Palette {
  id: string
  name: string
  note: string
  dark?: boolean
}

export const THEMES: Theme[] = [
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
    id: 'cloudy-night',
    name: 'Cloudy night',
    note: 'Dark and low contrast: overcast blue-grey, soft grey type, moonlit cream headings, dusty coral actions',
    dark: true,
    paper: '#252c36',
    surface: '#2c343f',
    band1: '#29313b',
    band2: '#313a46',
    ink: '#c2c7cb',
    soft: '#99a2aa',
    muted: '#96a396',
    primary: '#cfc6b3',
    primaryDeep: '#dbd3c3',
    accent: '#dd8b6d',
    accentDeep: '#e7a085',
    third: '#cfa34e',
    onAccent: '#212830',
    rule: '#807b6d',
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

export const DEFAULT_THEME_ID = 'original'

/** The dark theme the live site's toggle switches to. */
export const DARK_THEME_ID = 'cloudy-night'

/** The themes a visitor can choose on the live site. */
const PUBLIC_THEME_IDS = [DEFAULT_THEME_ID, DARK_THEME_ID]

const STORAGE_KEY = 'site-theme'

/** The theme showing now. */
export const currentThemeId = ref(DEFAULT_THEME_ID)

/** Whether the note saying the dark theme is on is showing: opened when
    the theme toggle switches to it (in case that was a slip), closed by
    its ×, its "switch back" button, or switching back any other way. */
export const darkNoticeOpen = ref(false)

export function applyTheme(id: string) {
  const theme = THEMES.find((t) => t.id === id)
  if (!theme) return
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
  currentThemeId.value = theme.id
  try {
    if (theme.id === DEFAULT_THEME_ID) localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, theme.id)
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
}

/** Put back the theme this browser chose last, before the first render.
    Outside development only the public themes are honoured. */
export function restoreTheme() {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(STORAGE_KEY)
  } catch {
    return
  }
  if (!saved || saved === DEFAULT_THEME_ID) return
  if (!import.meta.env.DEV && !PUBLIC_THEME_IDS.includes(saved)) return
  applyTheme(saved)
}
