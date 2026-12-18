<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { parseFrontmatter } from '../content/parseFrontmatter'

const rawReleases = import.meta.glob('../content/press/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

const rawMediaItems = import.meta.glob('../content/media/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

const releases = computed(() =>
  Object.values(rawReleases)
    .map((raw) => parseFrontmatter(raw).data)
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
    .map((item) => {
      const date = String(item.date ?? '')
      const url = String(item.url ?? '').trim()
      return {
        title: item.title,
        description: item.description,
        url,
        internal: url.startsWith('/'),
        displayDate: date
          ? new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })
          : '',
      }
    }),
)

const mentions = computed(() =>
  Object.values(rawMediaItems)
    .map((raw) => parseFrontmatter(raw).data)
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
    .map((item) => {
      const date = String(item.date ?? '')
      const url = String(item.url ?? '')
      return {
        outlet: item.outlet,
        title: item.title,
        description: item.description,
        cta: item.cta,
        url,
        thumbnail: item.thumbnail,
        internal: url.startsWith('/'),
        displayDate: date
          ? new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })
          : '',
      }
    }),
)
</script>

<template>
  <main class="page-content">
    <section class="press-intro" aria-labelledby="press-title">
      <p class="eyebrow">News &amp; Commentary</p>
      <h1 id="press-title">Media</h1>
      <p class="lede">
        Official announcements from Ratha Global, together with recent interviews and commentary
        by Dilip Ratha on remittances, migration, and development finance.
      </p>
    </section>

    <section class="press-releases-section band-1" aria-labelledby="releases-title">
      <h2 id="releases-title">Press Releases</h2>
      <ul v-if="releases.length">
        <li v-for="item in releases" :key="item.title + item.displayDate">
          <component
            :is="!item.url ? 'div' : item.internal ? RouterLink : 'a'"
            v-bind="
              item.url
                ? item.internal
                  ? { to: item.url }
                  : { href: item.url, target: '_blank', rel: 'noopener' }
                : {}
            "
            class="card-link press-entry"
            :class="{ 'press-entry-plain': !item.url }"
          >
            <p class="eyebrow">{{ item.displayDate }}</p>
            <h3 v-if="item.title" class="press-release-title">{{ item.title }}</h3>
            <p v-if="item.description" class="press-description">{{ item.description }}</p>
            <span v-if="item.url" class="press-cta">Read&nbsp;&rarr;</span>
          </component>
        </li>
      </ul>
      <p v-else class="empty-note">No press releases yet. Check back soon.</p>
    </section>

    <section class="media-section" aria-labelledby="mentions-title">
      <h2 id="mentions-title">In the Media</h2>
      <ul>
        <li v-for="item in mentions" :key="item.url">
          <component
            :is="item.internal ? RouterLink : 'a'"
            v-bind="
              item.internal
                ? { to: item.url }
                : { href: item.url, target: '_blank', rel: 'noopener' }
            "
            class="card-link media-entry"
            :class="{ 'has-thumbnail': item.thumbnail }"
          >
            <img
              v-if="item.thumbnail"
              class="media-thumbnail"
              :src="item.thumbnail"
              alt=""
              loading="lazy"
            >
            <div class="media-body">
              <p class="eyebrow">
                <span class="media-outlet">{{ item.outlet }}</span>
                <span class="eyebrow-divider">&middot;</span>
                {{ item.displayDate }}
              </p>
              <h3 v-if="item.title" class="media-title">{{ item.title }}</h3>
              <p v-if="item.description" class="media-description">{{ item.description }}</p>
              <span class="media-cta">{{ item.cta }}&nbsp;&rarr;</span>
            </div>
          </component>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
@media (min-width: 641px) {
  section {
    padding-left: 10%;
  }
}

.press-intro {
  padding-bottom: 1rem;
}

/* Press releases on a grey band, their cards in paper on it. */
.press-releases-section {
  margin-top: 1.5rem;
  padding-top: 2.75rem;
  padding-bottom: 3rem;
}

/* Clear space above "In the Media" so it reads as its own section, not a
   continuation of the press release list (3rem gap with the 0.5rem above). */
.media-section {
  padding-top: 3rem;
}

ul {
  list-style: none;
  padding-left: 0;
  margin: 0;
}

li {
  margin-bottom: 0;
}

li + li {
  margin-top: 1.25rem;
}

.empty-note {
  color: var(--color-moss);
}

.press-entry {
  display: block;
  padding: 1.75rem;
  background: var(--color-paper);
  transition: background 0.3s ease;
}

.press-entry-plain {
  cursor: default;
}

a.press-entry:hover,
a.press-entry:focus-visible {
  background: #faf8f3;
}

.press-entry .eyebrow {
  margin: 0 0 0.6rem;
}

.press-release-title {
  display: block;
  padding-bottom: 0;
  margin-bottom: 0.4rem;
  font-size: 1.45rem;
  line-height: 1.3;
}

.press-description {
  margin: 0;
  color: var(--color-ink);
}

.press-cta {
  display: inline-block;
  margin-top: 1rem;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

a.press-entry:hover .press-cta,
a.press-entry:focus-visible .press-cta {
  transform: translateX(6px);
}

.media-entry {
  display: block;
  padding: 1.75rem;
  background: var(--band-1);
  transition: background 0.3s ease;
}

.media-entry.has-thumbnail {
  display: flex;
  align-items: stretch;
  gap: 1.5rem;
}

.media-thumbnail {
  flex-shrink: 0;
  align-self: stretch;
  width: 8.5rem;
  min-height: 8.5rem;
  max-height: 14rem;
  object-fit: cover;
  background: color-mix(in srgb, var(--band-1), var(--band-2));
}

.media-body {
  min-width: 0;
}

.media-entry:hover,
.media-entry:focus-visible {
  background: var(--band-2);
}

.media-entry .eyebrow {
  margin: 0 0 0.6rem;
}

.media-outlet {
  color: var(--color-terracotta);
  font-weight: 700;
}

.media-title {
  display: block;
  padding-bottom: 0;
  margin-bottom: 0.4rem;
  font-size: 1.45rem;
  line-height: 1.3;
}

.media-description {
  margin: 0;
  color: var(--color-ink);
}

.media-cta {
  display: inline-block;
  margin-top: 1rem;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.media-entry:hover .media-cta,
.media-entry:focus-visible .media-cta {
  transform: translateX(6px);
}

@media (max-width: 640px) {
  .media-section {
    padding-top: 2rem;
  }

  .press-entry,
  .media-entry {
    padding: 1.5rem 1.25rem;
  }

  .media-entry.has-thumbnail {
    gap: 1rem;
  }

  .media-thumbnail {
    width: 5rem;
    min-height: 5rem;
    max-height: 9rem;
  }

  .press-release-title,
  .media-title {
    font-size: 1.2rem;
  }
}
</style>
