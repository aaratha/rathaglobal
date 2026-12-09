<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router'

const router = useRouter()

// Clicking the card itself acts as a shortcut to Subscribe, same as the
// featured post card - but a click on the Learn more link itself must keep
// its own behavior, not be hijacked.
function onCardClick(event: MouseEvent) {
  if ((event.target as HTMLElement).closest('a')) return
  router.push('/subscribe')
}
</script>

<template>
  <div id="grr" class="grr-card" aria-labelledby="grr-title" @click="onCardClick">
    <p class="eyebrow grr-eyebrow">
      Coming December 2026
      <span class="eyebrow-divider">&middot;</span>
      First edition
    </p>
    <h2 id="grr-title" data-heading-group="highlights">Global Remittances Report &amp; Database</h2>
    <p class="grr-lede">
      An independent, authoritative account of remittance flows worldwide, published every June and
      December: the latest estimates for 218 economies, an estimate for 2026 and a forecast for
      2027.
    </p>
    <p class="grr-author">
      Led by Dilip Ratha, who compiled the first global tally of remittances and created the
      bilateral remittance matrix.
    </p>

    <div class="grr-actions">
      <RouterLink class="button grr-button" to="/subscribe">
        Learn more
        <span class="grr-button-arrow" aria-hidden="true">&rarr;</span>
      </RouterLink>
    </div>

    <RouterLink to="/launch-event" class="grr-event-banner">
      <span class="grr-event-banner-label">Virtual launch event</span>
      <span class="grr-event-banner-detail"
        >Wednesday, December 16, 2026 &middot; 9:00 a.m. EST&nbsp;&rarr;</span
      >
    </RouterLink>
  </div>
</template>

<style scoped>
.grr-card {
  position: relative;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  padding: 2rem 1.75rem;
  background: transparent;
  box-shadow: 0 0 0 rgba(0, 0, 0, 0);
  transition:
    background 0.3s ease,
    box-shadow 0.3s ease;
}

.grr-card:hover,
.grr-card:focus-within {
  z-index: 2;
  background: rgba(36, 59, 83, 0.12);
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.04),
    0 3px 8px rgba(0, 0, 0, 0.07),
    0 10px 20px rgba(0, 0, 0, 0.09);
}

/* Flex items stretch to the container's full width by default; without this
   the underline's active width:100% (see App.vue) would match that
   stretched box instead of the heading's own text. */
.grr-card h2 {
  align-self: flex-start;
}

.grr-eyebrow {
  margin: 0 0 0.6rem;
  color: var(--color-terracotta);
  font-weight: 700;
}

.grr-lede {
  margin: 0.4rem 0 0;
}

.grr-author {
  margin: 0.4rem 0 0;
  font-size: 1rem;
  font-style: italic;
  color: var(--color-ink);
}

.grr-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
  margin-top: auto;
  padding-top: 1.25rem;
}

.grr-button {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
}

.grr-button-arrow {
  transition: transform 0.2s ease;
}

.grr-button:hover,
.grr-button:focus-visible,
.grr-card:hover .grr-button,
.grr-card:focus-within .grr-button {
  color: var(--color-paper);
  background: #a24e38;
  transform: scale(1.05);
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.02),
    0 3px 8px rgba(0, 0, 0, 0.04),
    0 10px 20px rgba(0, 0, 0, 0.05);
}

.grr-button:hover .grr-button-arrow,
.grr-button:focus-visible .grr-button-arrow,
.grr-card:hover .grr-button-arrow,
.grr-card:focus-within .grr-button-arrow {
  transform: translateX(3px);
}

/* A secondary notice, not a second headline - sits below the primary
   Learn more CTA with its own divider, same relationship the Subscribe
   page's own event banner has to that page's content. */
.grr-event-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.3rem 0.75rem;
  margin-top: 1.25rem;
  padding-top: 1rem;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
  color: var(--color-ink);
  text-decoration: none;
  font-size: 0.85rem;
}

.grr-event-banner:hover,
.grr-event-banner:focus-visible {
  color: var(--color-terracotta);
}

.grr-event-banner-label {
  color: var(--color-terracotta);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.7rem;
}

.grr-disclaimer {
  margin: 1rem 0 0;
  font-size: 0.95rem;
  line-height: 1.5;
  color: var(--color-brass);
}
</style>
