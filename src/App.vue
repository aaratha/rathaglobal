<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import NavBar from './components/navbar.vue'
import SiteFooter from './components/footer.vue'
import FrontmatterBar from './components/frontmatter-bar.vue'
import LeafIcon from './components/leaf-icon.vue'
import EventBanner from './components/event-banner.vue'
import BackToTop from './components/back-to-top.vue'
import ImageLightbox from './components/image-lightbox.vue'
import ThemeNotice from './components/theme-notice.vue'
import SignedInNotice from './components/signed-in-notice.vue'

// Development only: never part of a production build.
const DevThemePicker = import.meta.env.DEV
  ? defineAsyncComponent(() => import('./components/dev-theme-picker.vue'))
  : null

const route = useRoute()
const isHome = computed(() => route.path === '/')

const growthTrackEl = ref<HTMLElement | null>(null)
const growthFillHeight = ref(0)
const growthTrackHeight = ref(0)

const vineReachFraction = 0.75

// Three staggered "waves" of leaves: each uses its own viewport reach point
// (how far down the screen a leaf needs to be before it starts growing) and
// its own fractional offset along the vine, so the three series interleave
// between each other instead of stacking on the same spots. bonusMax/
// bonusWindow drive a second, much subtler growth that continues after the
// initial reveal - "grows a little more the longer it's been on screen",
// parameterized simply as extra scroll distance past the reveal window, with
// its own cap and pacing per series.
const sproutSeriesConfig = [
  { reachFraction: 0.5, offset: 0, bonusMax: 0.28, bonusWindow: 250 },
  // { reachFraction: 0.35, offset: 1 / 3, bonusMax: 0.22, bonusWindow: 350 },
  // { reachFraction: 0.25, offset: 2 / 3, bonusMax: 0.35, bonusWindow: 180 },
]
const sproutReaches = ref<number[]>(sproutSeriesConfig.map(() => 0))

const sproutCount = 10
// How much of the average gap between sprouts to randomize, so they don't
// land in a perfectly even ladder up the vine.
const sproutIntervalJitter = 0.6
// Keep sprouts clear of the hero banner at the top of the page - expressed in
// px (not a fraction of track height) since the hero's height doesn't scale
// with how much content follows it.
const sproutTopMarginPx = 500
// How much scroll distance (px) it takes a leaf to go from just-sprouted to
// full size.
const sproutRevealWindow = 70
const leafWidth = 20
// Set in CSS (--vine-left on .growth-track): halfway between the page's
// left edge and the home rows' text, at every width.
const vineLeft = 'var(--vine-left)'
const vineWidth = 2

// Each non-symmetric variant gets fully independent right/left settings
// (rotation in deg, mirror to flip artwork drawn facing the wrong way,
// xOffset in px = gap from the vine's near edge, negative overlaps it) so
// tuning one side never throws off the other. `symmetric` artwork (the
// two-lobed variant, which isn't a single directional leaf) instead renders
// centered on the vine, shifted by its own xOffset, with one fixed rotation.
//
// To flip a variant's artwork vertically without adding a new transform (and
// without disturbing the vine-attachment pivot), use the identity
// scaleY(-1)&rotate(deg) === rotate(180-deg)&scaleX(-1): set rotation to
// (180 - oldRotation) and toggle mirror, for both sides.
const leafConfig = [
  {
    // pointy (flipped vertically)
    symmetric: false,
    right: { rotation: 50, mirror: false, xOffset: 3 },
    left: { rotation: -50, mirror: true, xOffset: 15 },
  },
  {
    // double
    symmetric: true,
    right: { rotation: 60, mirror: false, xOffset: 12 },
    left: { rotation: -60, mirror: true, xOffset: 10 },
  },
  {
    // round (flipped vertically)
    symmetric: false,
    right: { rotation: 130, mirror: true, xOffset: 6 },
    left: { rotation: -130, mirror: false, xOffset: 18 },
  },
]

// Build position/variant first, then assign sides from a pre-balanced,
// shuffled pool - independent coin flips are fair on average but a single
// page load only draws ~10 samples, so pure Math.random() per leaf can (and
// visibly does) land lopsided in any one session. Guaranteeing an even split
// up front, then shuffling and de-clumping it, keeps every load balanced
// while still looking randomly ordered.
function buildBalancedSides(count: number): ('right' | 'left')[] {
  const sides: ('right' | 'left')[] = Array.from({ length: count }, (_, i) =>
    i % 2 === 0 ? 'right' : 'left',
  )
  for (let i = sides.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = sides[i]!
    sides[i] = sides[j]!
    sides[j] = temp
  }
  for (let i = 2; i < sides.length; i++) {
    if (sides[i] === sides[i - 1] && sides[i] === sides[i - 2]) {
      const swapIndex = sides.findIndex((s, idx) => idx > i && s !== sides[i])
      if (swapIndex !== -1) {
        const temp = sides[i]!
        sides[i] = sides[swapIndex]!
        sides[swapIndex] = temp
      }
    }
  }
  return sides
}

const sproutSides = buildBalancedSides(sproutSeriesConfig.length * sproutCount)
let sproutSideIndex = 0

const sproutInterval = 1 / (sproutCount + 1)

const sprouts = sproutSeriesConfig
  .flatMap((series, seriesIndex) =>
    Array.from({ length: sproutCount }, (_, i) => {
      const base = (i + 1 + series.offset) / (sproutCount + 1)
      const jitter = (Math.random() * 2 - 1) * sproutInterval * sproutIntervalJitter
      return {
        fraction: Math.max(0, Math.min(1, base + jitter)),
        series: seriesIndex,
        variant: i % 3,
      }
    }),
  )
  .sort((a, b) => a.fraction - b.fraction)
  .map((sprout) => {
    const side = sproutSides[sproutSideIndex++]!
    const config = leafConfig[sprout.variant]
    const sideConfig = config?.[side] ?? { rotation: 0, mirror: false, xOffset: 0 }
    const rotation = sideConfig.rotation
    const mirrored = sideConfig.mirror
    const left = config?.symmetric
      ? side === 'right'
        ? `calc(${vineLeft} - ${leafWidth / 2}px + ${sideConfig.xOffset}px)`
        : `calc(${vineLeft} - ${leafWidth / 2}px - ${sideConfig.xOffset}px)`
      : side === 'right'
        ? `calc(${vineLeft} + ${vineWidth}px + ${sideConfig.xOffset}px)`
        : `calc(${vineLeft} - ${leafWidth}px - ${sideConfig.xOffset}px)`
    return {
      ...sprout,
      side,
      rotation,
      mirrored,
      left,
      symmetric: config?.symmetric ?? false,
    }
  })

// Temporarily disabled - flip back to true to restore the subtle post-reveal
// growth.
const sproutBonusEnabled = false

const sproutVisuals = computed(() =>
  sprouts.map((sprout) => {
    const thresholdPx =
      sproutTopMarginPx + sprout.fraction * (growthTrackHeight.value - sproutTopMarginPx)
    const reach = sproutReaches.value[sprout.series] ?? 0
    const distance = reach - thresholdPx
    const progress = Math.max(0, Math.min(1, distance / sproutRevealWindow))
    const series = sproutSeriesConfig[sprout.series]
    const bonusDistance = Math.max(0, distance - sproutRevealWindow)
    const bonus =
      sproutBonusEnabled && series
        ? series.bonusMax * Math.max(0, Math.min(1, bonusDistance / series.bonusWindow))
        : 0
    return {
      opacity: progress,
      scale: 0.3 + 0.7 * progress + bonus,
    }
  }),
)

let ticking = false
let growthResizeObserver: ResizeObserver | null = null

function updateGrowthLine() {
  if (!growthTrackEl.value) return
  const rect = growthTrackEl.value.getBoundingClientRect()
  growthTrackHeight.value = rect.height

  // Once the page is scrolled all the way to the bottom (footer in view),
  // force the vine and every leaf to their fully-grown state, regardless of
  // where their individual viewport-relative reach points would otherwise
  // land - so the vine always finishes growing by the time you reach the
  // footer instead of possibly stalling partway.
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 1
  if (atBottom) {
    growthFillHeight.value = rect.height
    // Pad past the track's own height so every leaf's reveal distance clears
    // sproutRevealWindow even if its threshold sits right at the bottom edge.
    sproutReaches.value = sproutSeriesConfig.map(() => rect.height + sproutRevealWindow)
    return
  }

  const vineReach = window.innerHeight * vineReachFraction - rect.top
  growthFillHeight.value = Math.max(0, Math.min(rect.height, vineReach))
  sproutReaches.value = sproutSeriesConfig.map((series) => {
    const reachPx = window.innerHeight * series.reachFraction - rect.top
    return Math.max(0, Math.min(rect.height, reachPx))
  })
}

// Expand the underline on whichever section heading is closest to the
// viewport's vertical center - only ever one at a time, except headings that
// sit side by side on the same row (e.g. Clients/Services), which are
// grouped so they expand together as a pair.
function updateHeadingHighlights() {
  const viewportHeight = window.innerHeight
  const centerY = viewportHeight / 2
  const headings = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.page-content section h2, .page-content .solution-title',
    ),
  )

  // Headings sharing a `data-heading-group` (e.g. side-by-side cards whose
  // titles don't happen to land at the same pixel row) are grouped
  // explicitly, regardless of position; everything else still falls back to
  // the same-row proximity check.
  const groups: HTMLElement[][] = []
  headings.forEach((h2) => {
    const groupKey = h2.dataset.headingGroup
    const top = h2.getBoundingClientRect().top
    const group = groups.find((g) => {
      const gKey = g[0]!.dataset.headingGroup
      if (groupKey && gKey && groupKey === gKey) return true
      return Math.abs(g[0]!.getBoundingClientRect().top - top) < 4
    })
    if (group) group.push(h2)
    else groups.push([h2])
  })

  let closestGroup: HTMLElement[] | null = null
  let closestDistance = Infinity
  groups.forEach((group) => {
    const rects = group.map((h2) => h2.getBoundingClientRect())
    const top = Math.min(...rects.map((r) => r.top))
    const bottom = Math.max(...rects.map((r) => r.bottom))
    const distance = Math.abs((top + bottom) / 2 - centerY)
    if (distance < closestDistance) {
      closestDistance = distance
      closestGroup = group
    }
  })

  groups.forEach((group) => {
    const isActive = group === closestGroup && closestDistance < viewportHeight * 0.5
    group.forEach((h2) => h2.classList.toggle('heading-centered', isActive))
  })
}

// The masthead (banner, frontmatter bar, nav) sits in the page and
// scrolls away with it; scroll only drives the home page's vine and the
// section-heading highlight.
function handleScroll() {
  if (ticking) return
  ticking = true
  window.requestAnimationFrame(() => {
    ticking = false
    updateGrowthLine()
    updateHeadingHighlights()
  })
}

onMounted(() => {
  updateGrowthLine()
  updateHeadingHighlights()
  growthResizeObserver = new ResizeObserver(() => {
    updateGrowthLine()
    updateHeadingHighlights()
  })
  if (growthTrackEl.value) growthResizeObserver.observe(growthTrackEl.value)
  window.addEventListener('scroll', handleScroll, { passive: true })
  window.addEventListener('resize', updateGrowthLine)
  window.addEventListener('resize', updateHeadingHighlights)
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
  window.removeEventListener('resize', updateHeadingHighlights)
  window.removeEventListener('resize', updateGrowthLine)
  growthResizeObserver?.disconnect()
})
</script>

<template>
  <div class="page-shell">
    <div class="masthead">
      <EventBanner />
      <FrontmatterBar />
      <NavBar />
    </div>
    <div ref="growthTrackEl" class="growth-track">
      <template v-if="isHome">
        <div class="growth-line-fill" :style="{ height: `${growthFillHeight}px` }" />
        <div
          v-for="(sprout, i) in sprouts"
          :key="i"
          class="growth-sprout"
          :class="`growth-sprout-${sprout.side}`"
          :style="{
            top: `calc(${sproutTopMarginPx}px + ${sprout.fraction} * (100% - ${sproutTopMarginPx}px))`,
            left: sprout.left,
            opacity: sproutVisuals[i]?.opacity ?? 0,
            transformOrigin: sprout.symmetric ? 'center' : undefined,
            transform: `rotate(${sprout.rotation}deg) scale(${(sproutVisuals[i]?.scale ?? 0.3).toFixed(3)})${sprout.mirrored ? ' scaleX(-1)' : ''}`,
          }"
        >
          <LeafIcon :variant="sprout.variant" />
        </div>
      </template>
      <router-view />
    </div>
    <SiteFooter />
    <BackToTop />
    <ImageLightbox />
    <ThemeNotice />
    <SignedInNotice />
    <DevThemePicker v-if="DevThemePicker" />
  </div>
</template>

<style>
:root {
  /* The palette. Every colour on the site comes from these, so the dev-only
     theme picker (components/dev-theme-picker.vue) can swap all of them.
     The names are the default palette's; the roles are what matter:

     Surfaces: the page, a raised surface (inputs, cards), and two section
     bands. The bands are the tone the home page's news cards had as a navy
     wash over the paper (5%, and about 10% on hover), as solid colours. */
  --color-paper: #f3efe6;
  --color-surface: #faf8f3;
  --band-1: #e9e6df;
  --band-2: #dedcd5;
  /* Text: body ink, softer body text, and the muted label colour. */
  --color-ink: #17211f;
  --color-text-soft: #4a5551;
  --color-moss: #66735a;
  /* Three primaries, each with a deeper step for hover and pressed states:
     indigo for headings and quiet buttons, terracotta for links and the
     main actions, saffron for small highlights. */
  --color-indigo: #243b53;
  --color-indigo-deep: #1a2d40;
  --color-terracotta: #b85c45;
  --color-terracotta-deep: #a24e38;
  --color-saffron: #d39a3a;
  /* Text on a filled indigo or terracotta button, and on the home banner's
     photo (always light, whatever the theme). */
  --color-on-accent: #f3efe6;
  --color-on-photo: #f3efe6;
  /* Secondary tones, and the thin rules between rows, mixed from brass. */
  --color-muted-rose: #b9827a;
  --color-brass: #a88958;
  --rule-base: #a88958;
  --rule: color-mix(in srgb, var(--rule-base) 35%, transparent);
  --rule-soft: color-mix(in srgb, var(--rule-base) 20%, transparent);
  --rule-strong: color-mix(in srgb, var(--rule-base) 50%, transparent);
  --font-serif: 'Asul', Georgia, 'Times New Roman', serif;
}

* {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
  overflow-x: hidden;
}

body {
  margin: 0;
  background: var(--color-paper);
  color: var(--color-ink);
  font-family: 'Helvetica Neue', Arial, sans-serif;
}

img {
  max-width: 100%;
}

h1,
h2,
h3,
h4 {
  font-family: var(--font-serif);
  color: var(--color-indigo);
  margin: 0 0 0.5rem 0;
  padding: 0;
}

a {
  color: var(--color-terracotta);
}

a:hover,
a:focus-visible {
  color: var(--color-brass);
}

.eyebrow {
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.78rem;
}

/* A page's own title (not the home banner's, which sets its own): one
   serif size across the site, wrapping into even lines. */
.page-content h1 {
  font-size: clamp(2.1rem, 3.3vw, 2.6rem);
  line-height: 1.15;
  text-wrap: balance;
}

/* A page's opening paragraph: a little larger, in ink, with the rest of
   the intro in --color-text-soft. */
.lede {
  color: var(--color-ink);
  font-size: 1.16rem;
  line-height: 1.6;
}

/* A full-width colour band behind an element, as on Publications, without
   moving its content: the colour is painted out to the window's edges
   (box-shadow, clipped to the element's own height), so the element keeps
   its place in the page's column. */
.band-1,
.band-2 {
  background: var(--band-bg);
  box-shadow: 0 0 0 100vmax var(--band-bg);
  clip-path: inset(0 -100vmax);
}

.band-1 {
  --band-bg: var(--band-1);
}

.band-2 {
  --band-bg: var(--band-2);
}

/* Dark themes (dev theme picker): the black logo drawn light. */
html[data-theme-mode='dark'] img[src*='ratha_global_new_no_border'] {
  filter: invert(1);
}

/* ------------------------------------------------------------------
   Page rows, the layout Publications set: each section a full-width
   row, alternating paper and a band, with a small serif heading and a
   caps sublabel in a narrow column on the left and the content beside it
   at reading width. Rows on the same colour are divided by a thin rule.

   <section class="row [band-1]">
     <div class="row-inner">
       <header class="row-head"><h2 class="row-title">..</h2>
         <p class="row-sublabel">..</p></header>
       <div class="row-body">..</div>
     </div>
   </section>
   ------------------------------------------------------------------ */
section.row {
  --row-inset: max(2rem, 5vw);
  --row-label: clamp(11rem, 17vw, 16rem);
  padding: 4.5rem 0;
}

.row:not(.band-1, .band-2) + .row:not(.band-1, .band-2) {
  border-top: 1px solid var(--rule);
}

.row-inner {
  display: grid;
  grid-template-columns: var(--row-label) minmax(0, 1fr);
  gap: 1.5rem 4rem;
  max-width: 76rem;
  margin: 0 auto;
  padding: 0 var(--row-inset);
}

.row-head {
  min-width: 0;
}

section .row-title,
.row-title {
  display: block;
  margin: 0;
  padding: 0;
  font-size: 1.5rem;
  line-height: 1.2;
  letter-spacing: 0;
}

section .row-title::after {
  display: none;
}

.row-sublabel {
  margin: 0.55rem 0 0;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  line-height: 1.5;
  text-transform: uppercase;
}

.row-body {
  min-width: 0;
  max-width: 52rem;
}

.row-body p,
.row-body li {
  color: var(--color-text-soft);
  font-size: 1rem;
  line-height: 1.65;
}

.row-body .lede {
  color: var(--color-ink);
  font-size: 1.12rem;
}

.row-body .eyebrow {
  font-size: 0.78rem;
  line-height: 1.5;
}

/* A row whose content runs the full width instead of beside a label. */
.row-wide .row-inner {
  grid-template-columns: minmax(0, 1fr);
}

.row-wide .row-body {
  max-width: none;
}

/* The serif text link with an arrow used across Publications. */
.text-link {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35em;
  color: var(--color-terracotta);
  font-weight: 700;
  text-decoration: none;
}

.text-link::after {
  content: '\2192';
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.text-link:hover,
.text-link:focus-visible {
  color: var(--color-terracotta-deep);
}

.text-link:hover::after,
.text-link:focus-visible::after {
  transform: translateX(4px);
}

/* The one loud button on a row. */
.button.button-primary {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-weight: 700;
}

.button.button-primary:hover,
.button.button-primary:focus-visible {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
}

/* A row with its heading above the content instead of beside it: the
   title and its sublabel on one line, as Publications' tier headings. */
.row-stacked .row-inner {
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
}

.row-stacked .row-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.25rem 0.9rem;
  margin-bottom: 2.25rem;
}

.row-stacked .row-sublabel {
  margin: 0;
}

/* A page's own header, as Publications': eyebrow, title and a lede at
   reading width, on the rows' left edge. */
section.row.page-head {
  padding: 3.5rem 0 3rem;
}

.page-head .row-inner {
  grid-template-columns: minmax(0, 1fr);
}

.page-head .eyebrow {
  margin: 0 0 0.75rem;
}

.page-head h1 {
  margin: 0;
}

.page-head .lede {
  max-width: 48rem;
  margin: 1.25rem 0 0;
}

.page-head .lede + p {
  max-width: 48rem;
  margin: 0.9rem 0 0;
  color: var(--color-text-soft);
  line-height: 1.65;
}

/* A list of entries (notes, press releases, coverage): each a link with an
   eyebrow, a serif title, a line of text and a "Read" link, divided by
   rules. */
.entries {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--rule);
}

.entries > li {
  margin: 0;
  border-bottom: 1px solid var(--rule);
}

.entry {
  display: block;
  padding: 1.75rem 0;
  color: inherit;
  text-decoration: none;
}

.entry .eyebrow {
  margin: 0 0 0.5rem;
}

section .entry-title,
.entry-title {
  display: block;
  margin: 0;
  padding: 0;
  font-size: 1.3rem;
  line-height: 1.3;
  letter-spacing: 0;
  transition: color 0.2s ease;
}

section .entry-title::after {
  display: none;
}

.row-body .entry-text,
.entry-text {
  margin: 0.5rem 0 0;
  color: var(--color-text-soft);
  font-size: 0.98rem;
  line-height: 1.6;
}

.row-body .entry-byline,
.entry-byline {
  margin: 0.4rem 0 0;
  color: var(--color-moss);
  font-size: 0.9rem;
  font-style: italic;
}

.entry .text-link {
  margin-top: 0.9rem;
}

.entry:hover,
.entry:focus-visible {
  color: inherit;
}

.entry:hover .entry-title,
.entry:focus-visible .entry-title {
  color: var(--color-terracotta);
}

.entry:hover .text-link::after,
.entry:focus-visible .text-link::after {
  transform: translateX(4px);
}

/* A plain list of links, one per line between rules, with an arrow. */
.link-rows {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--rule);
}

.link-rows > li {
  margin: 0;
  border-bottom: 1px solid var(--rule);
}

.link-rows a {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1.5rem;
  padding: 0.9rem 0;
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: 1.08rem;
  line-height: 1.4;
  text-decoration: none;
}

.link-rows a::after {
  content: '\2192';
  flex-shrink: 0;
  color: var(--color-terracotta);
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.link-rows a:hover,
.link-rows a:focus-visible {
  color: var(--color-terracotta);
}

.link-rows a:hover::after,
.link-rows a:focus-visible::after {
  transform: translateX(4px);
}

/* A narrower page column, with wider margins, for pages that are one
   column of text or a single list (Notes, Media): every row on the page
   takes it, so the header and the lists share one left edge. */
.row-narrow .row-inner {
  max-width: 62rem;
}

@media (max-width: 900px) {
  .row-inner {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 640px) {
  section.row {
    --row-inset: 1.5rem;
    padding: 3rem 0;
  }
}

.eyebrow-divider {
  margin: 0 0.4em;
  color: color-mix(in srgb, var(--color-moss) 40%, transparent);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 400;
  text-transform: none;
}

.card-link {
  display: block;
  color: inherit;
  text-decoration: none;
}

.card-link:hover,
.card-link:focus-visible {
  color: var(--color-terracotta);
}

.button {
  display: inline-block;
  padding: 0.6rem 1.25rem;
  margin: 0;
  border: 1px solid var(--rule);
  border-radius: 0;
  background: var(--color-paper);
  color: var(--color-indigo);
  font: inherit;
  font-weight: 400;
  line-height: 1.4;
  text-decoration: none;
  text-align: center;
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
  transition:
    box-shadow 0.25s ease,
    transform 0.25s ease,
    color 0.2s ease;
}

.button:hover,
.button:focus-visible {
  color: var(--color-moss);
  transform: translateY(-2px);
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.02),
    0 3px 8px rgba(0, 0, 0, 0.04),
    0 10px 20px rgba(0, 0, 0, 0.05);
}

.page-shell {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

/* The masthead sits at the top of the page and scrolls away with it.
   --masthead-inset: its distance from the window's edges. */
.masthead {
  --masthead-inset: max(2rem, 3.5vw);
  position: relative;
  z-index: 20;
  background: var(--color-paper);
}

.page-content {
  flex: 1;
  margin: 0 auto;
  padding: 1rem 0 3rem;
}

.growth-track {
  /* Home's row text starts 10% of the track plus 3rem in from the track's
     edge (HomeView .row-inner); the track is centred, (100vw - 100%) / 2
     in from the page's edge. Halve the whole distance from the page's
     edge, less half the line's width. */
  --vine-left: calc(5% + 1.5rem - (100vw - 100%) / 4 - 1px);
  position: relative;
  width: 100%;
  max-width: 90rem;
  margin: 0 auto;
}

.growth-line-fill {
  position: absolute;
  top: 0;
  left: var(--vine-left);
  width: 2px;
  pointer-events: none;
  z-index: 1;
  background: var(--color-moss);
  transition: height 0.15s linear;
  will-change: height;
}

.growth-sprout {
  position: absolute;
  width: 20px;
  height: 20px;
  margin-top: -10px;
  color: var(--color-moss);
  transition:
    opacity 0.15s linear,
    transform 0.15s linear;
  pointer-events: none;
  z-index: 1;
}

.growth-sprout-right {
  transform-origin: left center;
}

.growth-sprout-left {
  transform-origin: right center;
}

section {
  margin: 0;
  padding: 2.75rem 10% 2.75rem 20%;
}

@media (min-width: 1440px) {
  section {
    padding-top: 3.75rem;
    padding-bottom: 3.75rem;
  }

  section h2 {
    font-size: 2.1rem;
  }

  section p,
  section li {
    font-size: 1.15rem;
  }
}

section h2 {
  position: relative;
  display: inline-block;
  padding-bottom: 0.6rem;
  margin-bottom: 1.5rem;
  letter-spacing: 0.02em;
}

section h2::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: 0;
  width: 3rem;
  height: 3px;
  border-radius: 2px;
  background: var(--color-terracotta);
  transition: width 0.6s ease;
}

section h2.heading-centered::after {
  width: 100%;
}

@media (prefers-reduced-motion: reduce) {
  section h2::after {
    width: 100%;
    transition: none;
  }

  html {
    scroll-behavior: auto;
  }
}

#contact,
#highlights,
#services {
  scroll-margin-top: 6rem;
}

section p {
  margin-top: 0;
  line-height: 1.75;
}

section p + p {
  margin-top: 1rem;
}

ul {
  padding: 0;
  padding-left: 1.75rem;
  margin: 0;
}

li {
  margin-bottom: 0.4rem;
}

li::marker {
  font-size: 1.4em;
  color: var(--color-indigo);
}

@media (max-width: 640px) {
  /* The same 1.5rem side gutter as the rows (section.row's --row-inset). */
  section {
    padding: 2.75rem 1.5rem;
  }

  .growth-line-fill {
    display: none;
  }

  .growth-sprout {
    display: none;
  }
}
</style>
