<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="coming-soon-title">
      <div class="content-container">
        <p class="eyebrow">Products</p>
        <h1 id="coming-soon-title">Coming soon</h1>
        <p>
          Reports and data access isn't open yet. In the meantime, see the
          <RouterLink to="/subscribe">Global Remittances Report &amp; Database</RouterLink>
          page for pricing and access, or sign up to hear when it's ready.
        </p>
        <p class="coming-soon-actions">
          <RouterLink to="/subscribe" class="button product-cta">Go to Subscribe</RouterLink>
          <RouterLink to="/signup" class="button">Sign up for updates</RouterLink>
        </p>
      </div>
    </section>
  </main>
</template>

<style scoped>
section {
  padding-top: 1.1rem;
  padding-bottom: 1.1rem;
}

@media (min-width: 641px) {
  section {
    padding-left: 3%;
    padding-right: 3%;
  }
}

.content-container {
  max-width: 40rem;
  margin: 0 auto;
}

.coming-soon-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  margin-top: 1.5rem;
}

.product-cta {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
}

.product-cta:hover,
.product-cta:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
}
</style>
