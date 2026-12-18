<script setup lang="ts">
import WhoWeAre from '../components/who-we-are.vue'
</script>

<template>
  <main class="page-content">
    <section aria-labelledby="about-title">
      <p class="eyebrow">About</p>
      <h1 id="about-title">About Ratha Global</h1>
      <!-- The sentence that used to sit in the home page banner. -->
      <p class="about-lead">
        Ratha Global supports public and private sector clients on Remittances, Diaspora Finances,
        Credit Enhancement, and Innovative Capital Solutions.
      </p>
      <WhoWeAre />
    </section>
  </main>
</template>

<style scoped>
.about-lead {
  margin-bottom: 1.5rem;
  color: var(--color-indigo);
  font-family: var(--font-serif);
  font-size: 1.25rem;
  line-height: 1.4;
}
</style>
