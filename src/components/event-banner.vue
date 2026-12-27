<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { parseFrontmatter } from '../content/parseFrontmatter'

// What the banner announces and where it links.
const LABEL = 'Launch Event'
const HEADLINE = 'Watch the Recording of the Global Remittances Report Launch'
const LINK = '/launch-event/recording'

// The line scrolling under the headline comes from the report's news
// release, so editing the post (or the CMS entry) updates the banner too.
const POST_SLUG = 'remittances-hit-record-highs-2026'

// Which text scrolls under the headline: the post's `description`, or the
// opening paragraph of the release itself. A post without a description
// falls back to its opening paragraph either way.
const PREVIEW_SOURCE: 'description' | 'first-paragraph' = 'description'

const posts = import.meta.glob('../content/posts/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>
const { data, content } = parseFrontmatter(posts[`../content/posts/${POST_SLUG}.md`] ?? '')

/** The first paragraph of the post's body, as plain text. */
function firstParagraph(markdown: string): string {
  const block = markdown
    .split(/\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .find((b) => b && !/^(#|\||-|\*\s|>|!\[|<)/.test(b))
  if (!block) return ''
  return block
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // links: keep the words
    .replace(/[*_`]+/g, '') // emphasis and code marks
    .replace(/\\\r?\n|\s+/g, ' ')
    .trim()
}

const preview =
  (PREVIEW_SOURCE === 'description' ? data.description : '') || firstParagraph(content)
</script>

<template>
  <RouterLink
    :to="LINK"
    class="event-banner"
    :aria-label="`${LABEL}: ${HEADLINE}`"
  >
    <span class="event-banner-head">
      <span class="event-banner-label" aria-hidden="true">{{ LABEL }}</span>
      <span class="event-banner-headline" aria-hidden="true">{{ HEADLINE }}&nbsp;&rarr;</span>
    </span>
    <!-- The preview scrolls as a ticker under the still headline. The track
         is two identical groups and slides by exactly one group's width, so
         the loop has no seam; each group repeats the text enough to be wider
         than any screen. The copies are decorative: the link's aria-label
         carries the headline, and the news release has the full text. -->
    <span v-if="preview" class="event-banner-ticker" aria-hidden="true">
      <span class="event-banner-track">
        <span v-for="group in 2" :key="group" class="event-banner-group">
          <span v-for="copy in 4" :key="copy" class="event-banner-detail">{{ preview }}</span>
        </span>
      </span>
    </span>
  </RouterLink>
</template>

<style scoped>
.event-banner {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  /* Side padding, shared with the ticker so it can reach back out to the
     banner's edges. */
  --event-banner-pad-x: 1.5rem;
  padding: 1.1rem var(--event-banner-pad-x) 0.95rem;
  border-bottom: 1px solid var(--color-terracotta);
  /* Solid, not a translucent tint: the vine has to stay hidden behind it.
     8% of the accent mixed into the page colour, so it follows the theme
     (on the default palette, #eee3d9). */
  background: color-mix(in srgb, var(--color-terracotta) 8%, var(--color-paper));
  /* Same full-bleed trick as HomeView's .hero - breaks out of whatever
     width-constrained ancestor this renders inside (on the homepage,
     that's .growth-track, which is also where the vine graphic sits) so
     it's always edge to edge and opaque over anything behind it. */
  width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  /* Several things nearby set their own z-index without establishing a
     new stacking context (the vine's leaf sprouts at 0 in App.vue,
     HomeView's .hero-gradient and .hero-inner at 1 and 2), so they all
     compare directly against this one. 5 clears all of them with room to
     spare, rather than this needing to be bumped again every time
     something else nearby picks a slightly higher number. */
  position: relative;
  z-index: 5;
  color: var(--color-ink);
  text-decoration: none;
  cursor: pointer;
}

.event-banner:hover,
.event-banner:focus-visible {
  background: color-mix(in srgb, var(--color-terracotta) 12%, var(--color-paper));
}

/* The label and the headline, still, on one line where they fit. */
.event-banner-head {
  display: flex;
  align-items: baseline;
  gap: 1.25rem;
  min-width: 0;
}

.event-banner-label {
  flex-shrink: 0;
  color: var(--color-terracotta);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.95rem;
}

.event-banner-headline {
  min-width: 0;
  font-size: 1.1rem;
  line-height: 1.35;
}

.event-banner:hover .event-banner-headline,
.event-banner:focus-visible .event-banner-headline {
  color: var(--color-terracotta);
}

/* The window the preview scrolls through. It runs the banner's full
   width, out through the side padding, so the text comes in and leaves at
   the banner's own edges, softened there by a short fade. */
.event-banner-ticker {
  --event-banner-fade: 1.25rem;
  display: block;
  min-width: 0;
  margin-inline: calc(-1 * var(--event-banner-pad-x));
  overflow: hidden;
  -webkit-mask-image: linear-gradient(
    90deg,
    transparent,
    #000 var(--event-banner-fade),
    #000 calc(100% - var(--event-banner-fade)),
    transparent
  );
  mask-image: linear-gradient(
    90deg,
    transparent,
    #000 var(--event-banner-fade),
    #000 calc(100% - var(--event-banner-fade)),
    transparent
  );
}

.event-banner-track {
  display: flex;
  width: max-content;
  /* About 25px a second: four copies of the description make a group
     roughly 3,500px wide. */
  animation: event-banner-scroll 140s linear infinite;
}

.event-banner-group {
  display: flex;
  flex-shrink: 0;
}

.event-banner-detail {
  flex-shrink: 0;
  color: var(--color-text-soft);
  font-size: 0.95rem;
  white-space: nowrap;
}

/* Each copy ends with a small dot, so the repeats run on as one line
   instead of leaving a gap between them. Every copy has one, so the
   groups stay identical and the loop stays seamless. */
.event-banner-detail::after {
  content: '\2022';
  margin: 0 1.1rem;
  color: var(--color-terracotta);
}

/* The scroll keeps going under the pointer; it stops only when the
   banner has keyboard focus, so a keyboard user can read it. */
.event-banner:focus-visible .event-banner-track {
  animation-play-state: paused;
}

/* One full group has gone past when the track has moved half its width. */
@keyframes event-banner-scroll {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

/* No motion: the preview stands still under the headline, cut to two
   lines. */
@media (prefers-reduced-motion: reduce) {
  .event-banner-ticker {
    margin-inline: 0;
    -webkit-mask-image: none;
    mask-image: none;
  }

  .event-banner-track {
    width: auto;
    animation: none;
  }

  .event-banner-group:nth-child(2),
  .event-banner-detail:nth-child(n + 2) {
    display: none;
  }

  .event-banner-detail {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    white-space: normal;
  }

  .event-banner-detail::after {
    content: none;
  }
}

@media (max-width: 640px) {
  .event-banner {
    gap: 0.45rem;
    --event-banner-pad-x: 1.25rem;
    padding: 0.9rem var(--event-banner-pad-x) 0.8rem;
  }

  /* The label above the headline, so the headline keeps the full width. */
  .event-banner-head {
    flex-direction: column;
    gap: 0.2rem;
  }

  .event-banner-label {
    font-size: 0.82rem;
  }

  .event-banner-headline {
    font-size: 0.98rem;
  }

  .event-banner-detail {
    font-size: 0.88rem;
  }
}
</style>
