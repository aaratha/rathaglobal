<script setup lang="ts">
import { RouterLink } from 'vue-router'

const HEADLINE = 'Remittances Hit Record Highs in 2026; Outlook Uncertain for 2027'
</script>

<template>
  <RouterLink
    to="/notes/remittances-hit-record-highs-2026"
    class="event-banner"
    :aria-label="`News Release: ${HEADLINE}`"
  >
    <span class="event-banner-label" aria-hidden="true">News Release</span>
    <!-- The headline scrolls as a ticker. The track is two identical groups
         and slides by exactly one group's width, so the loop has no seam;
         each group repeats the headline enough to be wider than any screen.
         The copies are decorative: the link's aria-label carries the text. -->
    <span class="event-banner-ticker" aria-hidden="true">
      <span class="event-banner-track">
        <span v-for="group in 2" :key="group" class="event-banner-group">
          <span v-for="copy in 6" :key="copy" class="event-banner-detail"
            >{{ HEADLINE }}&nbsp;&rarr;</span
          >
        </span>
      </span>
    </span>
  </RouterLink>
</template>

<style scoped>
.event-banner {
  display: flex;
  align-items: baseline;
  gap: 1.25rem;
  padding: 1.25rem 1.5rem;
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
  color: var(--color-terracotta);
  background: color-mix(in srgb, var(--color-terracotta) 12%, var(--color-paper));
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

/* The window the headline scrolls through, with soft edges. */
.event-banner-ticker {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 2rem, #000 calc(100% - 2rem), transparent);
  mask-image: linear-gradient(90deg, transparent, #000 2rem, #000 calc(100% - 2rem), transparent);
}

.event-banner-track {
  display: flex;
  width: max-content;
  /* About 28px a second: six copies make a group roughly 3600px wide. */
  animation: event-banner-scroll 130s linear infinite;
}

.event-banner-group {
  display: flex;
  flex-shrink: 0;
}

.event-banner-detail {
  flex-shrink: 0;
  padding-right: 4rem;
  font-size: 1.1rem;
  white-space: nowrap;
}

/* Reading the headline or reaching for the link stops the scroll. */
.event-banner:hover .event-banner-track,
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

/* No motion: show a single, still headline. */
@media (prefers-reduced-motion: reduce) {
  .event-banner {
    flex-wrap: wrap;
    justify-content: center;
    text-align: center;
  }

  .event-banner-ticker {
    flex: 0 1 auto;
    overflow: visible;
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
    padding-right: 0;
    white-space: normal;
  }
}

@media (max-width: 640px) {
  .event-banner {
    padding: 1rem 1.25rem;
  }

  .event-banner-label {
    font-size: 0.82rem;
  }

  .event-banner-detail {
    font-size: 0.95rem;
  }
}
</style>
