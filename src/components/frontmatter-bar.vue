<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router'
import { parseFrontmatter } from '../content/parseFrontmatter'
import { useAuth } from '../composables/useAuth'
import { useLoginLink } from '../composables/useLoginLink'
import { prefetchRoute } from '../utils/prefetchRoute'
import ThemeToggle from './theme-toggle.vue'

const router = useRouter()
const { user, signOut } = useAuth()

async function onSignOut() {
  await signOut()
  router.push('/')
}

// Sends the visitor back to the page they were on once they log in.
const loginLinkQuery = useLoginLink()

// Same featured post as the homepage's highlights card (HomeView.vue) - kept
// as a matching hardcoded slug here too, since there's no shared "currently
// featured post" source to read from instead.
const featuredPostSlug = 'to-support-nepal-waive-remittance-fees'
const featuredPostRaw = import.meta.glob('../content/posts/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>
const featuredPostTitle = parseFrontmatter(
  featuredPostRaw[`../content/posts/${featuredPostSlug}.md`] ?? '',
).data.title

// The scrolling topic strip. Each topic links to its solutions page, the same
// pages the red arrows on the homepage's Services panel open. A topic without
// a `to` shows as plain text until it has a page.
const TICKER_TOPICS: { label: string; to?: string }[] = [
  { label: 'Remittances', to: '/solutions/remittances' },
  { label: 'Diaspora Bonds', to: '/solutions/diaspora-finance' },
  { label: 'Structured Finance & Guarantees', to: '/solutions/structured-finance' },
  { label: 'Credit Ratings', to: '/solutions/credit-ratings' },
  { label: 'Migration & Development', to: '/solutions/migration-development' },
]
</script>

<template>
  <div class="frontmatter-bar">
    <div class="frontmatter-top">
      <RouterLink to="/" class="site-title" aria-label="Ratha Global home">
        <img src="/ratha_global_new_no_border.png" alt="" class="site-title-logo" >
        <span class="site-title-text-group">
          <span class="site-title-text">RATHA GLOBAL</span>
          <span class="site-title-tagline">Remittances and Development Finance Advisory</span>
        </span>
      </RouterLink>

      <div class="masthead-right">
        <!-- Hidden for now (see .masthead-columns below) in favor of the
             login button taking the masthead's top-right spot - left in
             place, not deleted, so it's easy to bring back. -->
        <div class="masthead-columns">
          <nav class="solutions-links" aria-label="Solutions">
            <a href="/#services" class="column-label">Solutions</a>
            <RouterLink
              to="/solutions/remittances"
              class="masthead-detail-link"
              @mouseenter="prefetchRoute('/solutions/remittances')"
              >Remittances, Payments, and Fintechs</RouterLink
            >
            <RouterLink
              to="/solutions/diaspora-finance"
              class="masthead-detail-link"
              @mouseenter="prefetchRoute('/solutions/diaspora-finance')"
              >Diaspora Finances</RouterLink
            >
            <RouterLink
              to="/solutions/structured-finance"
              class="masthead-detail-link"
              @mouseenter="prefetchRoute('/solutions/structured-finance')"
              >Structured Finance &amp; Guarantees</RouterLink
            >
          </nav>

          <nav class="featured-links" aria-label="Featured">
            <a href="/#highlights" class="column-label">Featured</a>
            <RouterLink to="/publications" class="masthead-detail-link"
              >Global Remittances Report &amp; Database</RouterLink
            >
            <RouterLink
              v-if="featuredPostTitle"
              :to="`/notes/${featuredPostSlug}`"
              class="masthead-detail-link"
              @mouseenter="prefetchRoute(`/notes/${featuredPostSlug}`)"
              >{{ featuredPostTitle }}</RouterLink
            >
          </nav>
        </div>

        <ThemeToggle />
        <button v-if="user" type="button" class="masthead-login" @click="onSignOut">
          LOG OUT
        </button>
        <RouterLink v-else :to="{ path: '/login', query: loginLinkQuery }" class="masthead-login"
          >LOG IN</RouterLink
        >
      </div>
    </div>

    <div class="eyebrow-marquee">
      <div class="eyebrow-track">
        <!-- The second copy only fills the loop: hidden from assistive tech, so
             its links are also kept out of the tab order. -->
        <p v-for="n in 2" :key="n" class="eyebrow" :aria-hidden="n === 2 || undefined">
          <template v-for="topic in TICKER_TOPICS" :key="topic.label">
            <RouterLink
              v-if="topic.to"
              :to="topic.to"
              class="eyebrow-link"
              :tabindex="n === 2 ? -1 : undefined"
              @mouseenter="prefetchRoute(topic.to)"
              >{{ topic.label }}</RouterLink
            >
            <template v-else>{{ topic.label }}</template>
            {{ ' ' }}<span class="eyebrow-divider">&middot;</span>{{ ' ' }}
          </template>
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.frontmatter-bar {
  /* Column: the title+links row sits above the eyebrow marquee, which spans
     the bar's full width (flex column's default align-items: stretch)
     rather than being bounded to just the title's share of a row. */
  display: flex;
  flex-direction: column;
  gap: 1.75rem;
  padding: 2.5rem 0 0;
}

.frontmatter-bar p {
  margin: 0;
}

.frontmatter-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
}

.site-title {
  display: flex;
  /* Allowed to shrink (and, via min-width: 0 below, to actually wrap its
     text rather than stopping at its content's own minimum width) so that
     on narrower screens where the links beside it (see .masthead-columns)
     need room too, the title gives up space instead of pushing them
     off-screen entirely. Harmless at normal widths, where it never actually
     needs to shrink. */
  flex-shrink: 1;
  min-width: 0;
  align-items: center;
  gap: 0.75rem;
  margin-left: 2rem;
  font-family: var(--font-serif);
  font-size: 2.8rem;
  line-height: 1;
  color: var(--color-ink);
  text-decoration: none;
}

/* Matches the combined height of the two stacked text lines next to it:
   title font-size (2.8rem) + the gap between lines (0.2rem) + tagline
   font-size (1.1rem), all at line-height: 1 so rem adds up directly to px. */
.site-title-logo {
  height: 4.1rem;
  width: auto;
}

/* The tagline stacks under the wordmark only (left-aligned with it), not
   the logo beside it. */
.site-title-text-group {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 0.2rem;
}

/* Fills out the title row with a bit more content/weight, rather than just
   logo + wordmark. */
.site-title-tagline {
  /* The serif "R"'s own left side-bearing makes the wordmark read as
     starting left of the tagline's true glyph edge even though both boxes
     start at the same x - nudge the tagline right slightly to compensate. */
  padding-left: 0.2rem;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 1.1rem;
  font-weight: 400;
  letter-spacing: 0.02em;
}

.site-title:hover,
.site-title:focus-visible {
  color: var(--color-terracotta);
}

.masthead-right {
  display: flex;
  flex-shrink: 0;
  /* .frontmatter-top centers all its children against the tall logo, which
     leaves a big empty gap above this short text link if it's centered or
     bottom-anchored. Pin it to the row's top instead so there's no gap
     above it at all. */
  align-self: flex-start;
  align-items: center;
  gap: 1.5rem;
  margin-right: 2rem;
}

/* The theme toggle (theme-toggle.vue) tucked in close beside LOG IN. It
   takes no room in the row (positioned just off this box's left edge), so
   it can never squeeze the title or wrap anything, at any width. */
.masthead-right {
  position: relative;
}

.masthead-right > .theme-toggle {
  position: absolute;
  top: 50%;
  right: 100%;
  margin-right: 0.35rem;
  transform: translateY(-50%);
}

.masthead-columns {
  /* Hidden for now - see the template comment above where it's rendered. */
  display: none;
  flex-shrink: 0;
  gap: 2.5rem;
}

/* Same quiet uppercase/letter-spaced treatment as .column-label - this
   replaces the Solutions/Featured columns in the masthead's top-right
   corner, so it reads as one more entry in that existing link system
   rather than an imported button bolted on beside the wordmark. */
.masthead-login {
  flex-shrink: 0;
  padding: 0 0 0.15rem;
  margin: 0;
  border: none;
  border-bottom: 1px solid var(--color-moss);
  background: none;
  color: var(--color-ink);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.95rem;
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    color 0.2s ease;
}

.masthead-login:hover,
.masthead-login:focus-visible {
  border-color: var(--color-terracotta);
  color: var(--color-terracotta);
}

/* The title and LOG IN sit a little further in from the window's edges
   on wider screens, with the nav row below lined up to them. */
@media (min-width: 641px) {
  .site-title {
    margin-left: var(--masthead-inset);
  }

  .masthead-right {
    margin-right: var(--masthead-inset);
  }
}

@media (max-width: 640px) {
  .frontmatter-bar {
    gap: 1rem;
    padding-top: 1.5rem;
  }

  .eyebrow-marquee {
    padding: 0.45rem 0;
  }

  .masthead-login {
    font-size: 0.8rem;
  }
}

.solutions-links,
.featured-links {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  align-items: flex-start;
  gap: 0.35rem;
  /* Caps each column's width so the longer labels wrap to a second line
     instead of each column claiming as much width as its longest label
     needs. */
  max-width: 13rem;
}

/* Quiet, light-weight labels (not styled as buttons) - same muted moss tone
   used for .eyebrow and other secondary labels elsewhere on the site, so
   they read as a quick reference list rather than competing for attention
   with the logo or the real nav below. A dedicated class (rather than
   ".solutions-links a") so it doesn't also catch .column-label, which is
   now a real link too and needs its own, different styling below. */
.masthead-detail-link {
  color: var(--color-moss);
  font-weight: 300;
  font-size: 0.85rem;
  line-height: 1.3;
  text-decoration: none;
  transition: color 0.2s ease;
}

.masthead-detail-link:hover,
.masthead-detail-link:focus-visible {
  color: var(--color-terracotta);
}

/* Mirrors the site's .eyebrow convention (uppercase, letter-spaced, moss)
   at a smaller scale, so each column reads as its own labeled group instead
   of two unlabeled lists that look like more navigation. Also a real link
   (to the homepage's services/highlights sections), so it gets its own
   hover treatment like the detail links above. */
.column-label {
  display: inline-block;
  margin-bottom: 0.15rem;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.7rem;
  text-decoration: none;
  transition: color 0.2s ease;
}

.column-label:hover,
.column-label:focus-visible {
  color: var(--color-terracotta);
}

/* The topic strip, between two fine rules so the masthead reads as
   ruled bands like the page rows below it. */
.eyebrow-marquee {
  overflow: hidden;
  padding: 0.7rem 0;
  border-top: 1px solid var(--rule);
  -webkit-mask-image: linear-gradient(
    to right,
    transparent 0,
    black 2rem,
    black calc(100% - 2rem),
    transparent 100%
  );
  mask-image: linear-gradient(
    to right,
    transparent 0,
    black 2rem,
    black calc(100% - 2rem),
    transparent 100%
  );
}

.eyebrow-track {
  display: flex;
  width: max-content;
  /* About 40px a second (one loop is roughly 1230px). */
  animation: eyebrow-scroll 31s linear infinite;
}

/* Hovering anywhere on the strip, or tabbing to one of its links, holds it
   still so a topic can be read and clicked. */
.eyebrow-marquee:hover .eyebrow-track,
.eyebrow-marquee:focus-within .eyebrow-track {
  animation-play-state: paused;
}

.eyebrow-link {
  color: inherit;
  text-decoration: none;
  transition: color 0.2s ease;
}

.eyebrow-link:hover,
.eyebrow-link:focus-visible {
  color: var(--color-terracotta);
  text-decoration: underline;
  text-underline-offset: 0.25em;
}

.eyebrow-track .eyebrow {
  white-space: nowrap;
  flex-shrink: 0;
  /* The masthead's own topic strip keeps its larger, lighter caps; the
     site-wide .eyebrow is now the small bold label. */
  font-size: 1.05rem;
  font-weight: 400;
  letter-spacing: 0.06em;
}

@keyframes eyebrow-scroll {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .eyebrow-track {
    animation: none;
  }
}

/* The title and the full links list stop fitting on one line somewhere in
   the 950-1000px range (depending on how long the featured post's title
   ends up being) - rather than dropping the links outright, keep just the
   two section labels (now real links to the homepage's services/highlights
   sections) laid out side by side, and drop the detail links under them.
   That's light enough to stay all the way down through phone widths too -
   see the 640px tier below, which only adds typography scaling on top of
   this, not a different treatment. */
@media (max-width: 1000px) {
  .masthead-columns {
    gap: 1rem;
  }

  .masthead-detail-link {
    display: none;
  }

  .column-label {
    /* The sole remaining content for each section once the detail links
       are gone - sized up from the small label-above-a-list treatment it
       has at full width, so it reads as its own link rather than an
       orphaned caption. */
    margin-bottom: 0;
    font-size: 1rem;
  }
}

/* Even just the two short labels (previous tier) start forcing the title
   and tagline to wrap somewhere in the 750-800px range, and badly by the
   time you reach the 640px tier below (where the title itself also starts
   wrapping) - the exact point moves around depending on how long the
   featured post's title ends up being, so this drops the links with a
   buffer well above where that wrapping actually starts, rather than
   fine-tuning against one specific piece of dynamic content. */
@media (max-width: 800px) {
  .masthead-columns {
    display: none;
  }
}

@media (max-width: 640px) {
  .masthead-columns {
    /* No room for extra nav columns on a phone-width header; PUBLICATIONS /
       MEDIA / CONTACT in the drawer below already cover primary navigation. */
    display: none;
  }

  /* On phones LOG IN / LOG OUT lives in the menu that the nav bar's menu
     button opens (navbar.vue), so the title has this row to itself. */
  .masthead-right {
    display: none;
  }

  /* The wordmark never wraps. At the full 2.1rem, logo + "RATHA GLOBAL"
     need about 290px, which fits from about 330px up; below that the size
     follows the screen width so it still fits on a 320px phone. The
     divisor leaves some headroom over the measured width (about 7em of
     Asul wordmark plus the logo). */
  .site-title {
    font-size: min(2.1rem, calc((100vw - 2.5rem) / 8.6));
    gap: 0.5rem;
    margin-left: 0.75rem;
  }

  .site-title-text {
    white-space: nowrap;
  }

  /* Scales with the wordmark (1.5em = 3.15rem at the full 2.1rem size, as
     before). */
  .site-title-logo {
    height: 1.5em;
  }

  /* The tagline is longer than the wordmark, so it wraps onto a second line
     under it on phones rather than shrinking to an unreadable size. */
  .site-title-tagline {
    font-size: max(0.7rem, 0.4em);
    line-height: 1.2;
  }

  .frontmatter-bar .eyebrow {
    font-size: 0.7rem;
  }
}
</style>
