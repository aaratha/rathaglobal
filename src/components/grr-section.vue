<script setup lang="ts">
import { RouterLink, useRouter } from 'vue-router'

const router = useRouter()

// Clicking the card itself acts as a shortcut to Publications, same as the
// featured post card - but a click on the Learn more link itself must keep
// its own behavior, not be hijacked.
function onCardClick(event: MouseEvent) {
  if ((event.target as HTMLElement).closest('a')) return
  router.push('/publications')
}
</script>

<template>
  <div id="grr" class="grr-card" aria-labelledby="grr-title" @click="onCardClick">
    <p class="eyebrow grr-eyebrow">
      <span class="grr-eyebrow-new">New</span>
      <span class="eyebrow-divider">&middot;</span>
      First edition, December 2026
    </p>
    <h2 id="grr-title" class="grr-title">Global Remittances Report &amp; Database</h2>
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
      <RouterLink class="button button-primary grr-button" to="/publications">
        Learn more and download
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
/* The report, first of the home page's highlights: the one filled button
   on that band. */
.grr-card {
  cursor: pointer;
}

.grr-eyebrow {
  margin: 0 0 0.75rem;
}

.grr-eyebrow-new {
  color: var(--color-terracotta);
}

.grr-title {
  margin: 0;
  font-size: 1.6rem;
  line-height: 1.2;
  text-wrap: balance;
}

section .grr-title::after {
  display: none;
}

.grr-lede {
  margin: 0.85rem 0 0;
  color: var(--color-ink);
  font-size: 1.02rem;
  line-height: 1.6;
}

.grr-author {
  margin: 0.6rem 0 0;
  color: var(--color-moss);
  font-size: 0.9rem;
  font-style: italic;
  line-height: 1.5;
}

.grr-actions {
  margin-top: auto;
  padding-top: 1.5rem;
}

.grr-button:hover,
.grr-button:focus-visible,
.grr-card:hover .grr-button {
  color: var(--color-on-accent);
  background: var(--color-terracotta-deep);
}
</style>
