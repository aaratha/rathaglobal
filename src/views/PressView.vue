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
        recording: String(item.recording ?? '').trim(),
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
    <section class="row row-narrow page-head" aria-labelledby="press-title">
      <div class="row-inner">
        <div>
          <p class="eyebrow">News &amp; Commentary</p>
          <h1 id="press-title">Media</h1>
          <p class="lede">
            Official announcements from Ratha Global, together with recent interviews and commentary
            by Dilip Ratha on remittances, migration, and development finance.
          </p>
        </div>
      </div>
    </section>

    <section class="row row-narrow row-stacked band-1" aria-labelledby="releases-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="releases-title" class="row-title">Press Releases</h2>
          <p class="row-sublabel">From Ratha Global</p>
        </header>
        <div class="row-body">
          <ul v-if="releases.length" class="entries">
            <li v-for="item in releases" :key="item.title + item.displayDate">
              <div class="entry release-entry">
                <p class="eyebrow">{{ item.displayDate }}</p>
                <h3 v-if="item.title" class="entry-title">{{ item.title }}</h3>
                <p v-if="item.description" class="entry-text">{{ item.description }}</p>
                <div v-if="item.url || item.recording" class="release-links">
                  <component
                    :is="item.internal ? RouterLink : 'a'"
                    v-if="item.url"
                    v-bind="
                      item.internal
                        ? { to: item.url }
                        : { href: item.url, target: '_blank', rel: 'noopener' }
                    "
                    class="text-link release-read"
                    :aria-label="`Read: ${item.title}`"
                    >Read</component
                  >
                  <RouterLink
                    v-if="item.recording"
                    :to="item.recording"
                    class="text-link release-recording"
                    >Watch report launch event</RouterLink
                  >
                </div>
              </div>
            </li>
          </ul>
          <p v-else class="entry-text">No press releases yet. Check back soon.</p>
        </div>
      </div>
    </section>

    <section class="row row-narrow row-stacked" aria-labelledby="mentions-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="mentions-title" class="row-title">In the Media</h2>
          <p class="row-sublabel">Interviews, op-eds and coverage</p>
        </header>
        <div class="row-body">
          <ul class="entries">
            <li v-for="item in mentions" :key="item.url">
              <component
                :is="item.internal ? RouterLink : 'a'"
                v-bind="
                  item.internal
                    ? { to: item.url }
                    : { href: item.url, target: '_blank', rel: 'noopener' }
                "
                class="entry media-entry"
              >
                <span class="media-thumbnail">
                  <img v-if="item.thumbnail" :src="item.thumbnail" alt="" loading="lazy" />
                </span>
                <span class="media-body">
                  <p class="eyebrow">
                    <span class="media-outlet">{{ item.outlet }}</span>
                    <span class="eyebrow-divider">&middot;</span>
                    {{ item.displayDate }}
                  </p>
                  <h3 v-if="item.title" class="entry-title">{{ item.title }}</h3>
                  <p v-if="item.description" class="entry-text">{{ item.description }}</p>
                  <span class="text-link">{{ item.cta }}</span>
                </span>
              </component>
            </li>
          </ul>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.entries {
  border-top: none;
}

.entries > li:first-child .entry {
  padding-top: 0;
}

.entries > li:last-child {
  border-bottom: none;
}

/* A release can carry two links, so the entry isn't one itself: "Read"
   stretches over the whole entry, and the recording's link sits above it. */
.release-entry {
  position: relative;
}

.release-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 2rem;
}

.release-read::before {
  content: '';
  position: absolute;
  inset: 0;
}

.release-recording {
  position: relative;
  z-index: 1;
}

/* Only the arrow of the link under the pointer moves. */
.release-entry:hover .release-recording:not(:hover)::after,
.release-entry:has(.release-recording:hover) .release-read::after {
  transform: none;
}

/* Coverage: the outlet's picture beside each entry. */
.media-entry {
  display: grid;
  grid-template-columns: 7.5rem minmax(0, 1fr);
  gap: 1.5rem;
  align-items: start;
}

.media-thumbnail {
  display: block;
  overflow: hidden;
  aspect-ratio: 1;
  background: var(--band-1);
}

.media-thumbnail img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

.media-entry:hover .media-thumbnail img,
.media-entry:focus-visible .media-thumbnail img {
  transform: scale(1.05);
}

.media-body {
  display: block;
}

.media-outlet {
  color: var(--color-terracotta);
}

@media (max-width: 640px) {
  .media-entry {
    grid-template-columns: 4.5rem minmax(0, 1fr);
    gap: 1rem;
  }
}
</style>
