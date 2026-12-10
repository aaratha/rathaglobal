<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <RouterLink to="/launch-event" class="event-banner">
    <span class="event-banner-label">Virtual launch event</span>
    <span class="event-banner-detail"
      >Wednesday, December 16, 2026 &middot; 9:00 a.m. EST &mdash; details &amp;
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
  gap: 0.4rem 1rem;
  padding: 0.85rem 1.5rem;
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
  /* The vine's leaf sprouts (position: absolute, z-index: 0 in App.vue)
     paint above plain in-flow boxes like this one per CSS stacking order,
     regardless of DOM order - without its own stacking context here, a
     sprout positioned near this band would still show over it even at
     full width. */
  position: relative;
  z-index: 1;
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
  font-size: 0.78rem;
}

.event-banner-detail {
  font-size: 0.9rem;
}

@media (max-width: 640px) {
  .event-banner {
    padding: 0.75rem 1rem;
  }

  .event-banner-detail {
    font-size: 0.85rem;
  }
}
</style>
