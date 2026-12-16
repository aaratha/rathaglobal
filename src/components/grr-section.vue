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
      New!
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
      <RouterLink class="button grr-download-button" to="/subscribe#download">
        Download the report
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.grr-card {
  position: relative;
  display: flex;
  flex-direction: column;
  /* On the home page this card is stretched to the height of the two post
     cards beside it - center its content in that height rather than
     leaving the extra space as a gap above the button. */
  justify-content: center;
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

/* Secondary to Learn more (which the whole card's click also leads to):
   same terracotta, outlined on paper, and it only reacts to its own hover. */
.grr-download-button {
  border-color: var(--color-terracotta);
  background: transparent;
  color: var(--color-terracotta);
  font-weight: 700;
}

.grr-download-button:hover,
.grr-download-button:focus-visible {
  color: #a24e38;
  border-color: #a24e38;
}

.grr-disclaimer {
  margin: 1rem 0 0;
  font-size: 0.95rem;
  line-height: 1.5;
  color: var(--color-brass);
}
</style>
