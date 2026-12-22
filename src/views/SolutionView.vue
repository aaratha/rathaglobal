<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute, RouterLink } from 'vue-router'
import { setMeta } from '../composables/useMeta'
import { solutions } from '../content/solutions'

const route = useRoute()

const solution = computed(() => solutions[route.params.slug as string])

watch(
  solution,
  (page) => {
    if (!page) return
    setMeta({
      title: `${page.title} | Ratha Global`,
      description: page.description,
      path: `/solutions/${page.slug}`,
    })
  },
  { immediate: true },
)

function contactMailto(title: string) {
  const subject = `Inquiry – ${title}`
  return `mailto:contact@rathaglobal.com?subject=${encodeURIComponent(subject)}`
}
</script>

<template>
  <main class="page-content">
    <template v-if="solution">
      <section class="row page-head" aria-labelledby="solution-title">
        <div class="row-inner">
          <div>
            <p class="eyebrow">Solutions</p>
            <h1 id="solution-title" class="solution-title">{{ solution.title }}</h1>
            <p class="lede">{{ solution.intro }}</p>
          </div>
        </div>
      </section>

      <section class="row row-stacked band-1" aria-labelledby="solution-what-title">
        <div class="row-inner">
          <header class="row-head">
            <h2 id="solution-what-title" class="row-title">What we do</h2>
            <p class="row-sublabel">{{ solution.categories.length }} areas of work</p>
          </header>
          <div class="row-body solution-body">
            <div class="solution-categories">
              <div
                v-for="category in solution.categories"
                :key="category.heading"
                class="solution-category"
              >
                <h3 class="solution-category-title">{{ category.heading }}</h3>
                <ul>
                  <li v-for="bullet in category.bullets" :key="bullet.text">
                    <strong v-if="bullet.bold">{{ bullet.bold }}:</strong> {{ bullet.text }}
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="row row-stacked" aria-labelledby="solution-contact-title">
        <div class="row-inner">
          <header class="row-head">
            <h2 id="solution-contact-title" class="row-title">Get in touch</h2>
            <p class="row-sublabel">contact@rathaglobal.com</p>
          </header>
          <div class="row-body">
            <p class="lede">Reach out to discuss how Ratha Global can support your work.</p>
            <a
              class="button button-primary solution-contact-button"
              :href="contactMailto(solution.title)"
              >Contact us</a
            >
          </div>
        </div>
      </section>
    </template>

    <section v-else class="row page-head" aria-labelledby="solution-not-found-title">
      <div class="row-inner">
        <div>
          <h1 id="solution-not-found-title">Solution not found</h1>
          <p class="lede">This page may have been moved or removed.</p>
          <RouterLink class="text-link" to="/">Back to home</RouterLink>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.solution-body {
  max-width: none;
}

/* Two newspaper columns (not a grid), so the categories read down the
   first column and then the second, in the source documents' order. Two
   whenever each can be at least 17rem wide (down to about 600px, so on
   tablets and narrow windows too), one on phones. */
.solution-categories {
  columns: 17rem 2;
  column-gap: clamp(2rem, 4vw, 3rem);
}

.solution-category {
  break-inside: avoid;
  margin-bottom: 2.25rem;
  padding-top: 1.1rem;
  border-top: 1px solid var(--rule);
}

.solution-category-title {
  margin: 0 0 0.6rem;
  font-size: 1.12rem;
  line-height: 1.3;
}

.solution-category ul {
  margin: 0;
  padding-left: 1.1rem;
}

.row-body .solution-category li {
  margin-bottom: 0.45rem;
  font-size: 0.98rem;
  line-height: 1.6;
}

.solution-category li::marker {
  font-size: 1em;
  color: var(--color-terracotta);
}

.solution-category strong {
  color: var(--color-ink);
  font-weight: 600;
}

.solution-contact-button {
  margin-top: 0.5rem;
}
</style>
