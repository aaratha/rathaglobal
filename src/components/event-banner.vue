<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <RouterLink to="/launch-event" class="event-banner">
    <span class="event-banner-label">Virtual launch event</span>
    <span class="event-banner-detail"
      >Wednesday, December 16, 2026 &middot; 9:45 a.m. EST &mdash; details &amp;
      registration&nbsp;&rarr;</span
    >
  </RouterLink>
</template>

<style scoped>
.event-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: center;
  gap: 0.5rem 1.25rem;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid var(--color-terracotta);
  /* Solid, not rgba(184, 92, 69, 0.08) over var(--color-paper) - that tint
     was only ever 8% opaque, so even once z-index put this in front of
     the vine (below), the vine still showed straight through it. This is
     that same blended color pre-computed as an opaque hex, so it looks
     identical over plain paper while still fully covering the vine. */
  background: #eee3d9;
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
  text-align: center;
  cursor: pointer;
}

.event-banner:hover,
.event-banner:focus-visible {
  color: var(--color-terracotta);
  background: #e9dcd0;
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

.event-banner-detail {
  font-size: 1.1rem;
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
