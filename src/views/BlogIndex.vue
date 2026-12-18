<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { parseFrontmatter } from '../content/parseFrontmatter'

const rawPosts = import.meta.glob('../content/posts/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

const rawPressReleases = import.meta.glob('../content/press/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

// A press release is sometimes published as an ordinary post (for its
// own page, with a Print-ready PDF - see src/content/press/*.md's own
// comment), which would otherwise list it here too. Its src/content/press/
// entry's url names that post's slug (e.g. "/notes/<slug>", or the older
// "/blog/<slug>", which redirects) - anything press names that way is a
// press release, not a note, so it's excluded from this page; it still has
// its own /notes/<slug> page, and still shows on /media.
const pressReleaseSlugs = computed<Set<string>>(
  () =>
    new Set(
      Object.values(rawPressReleases)
        .map((raw) => String(parseFrontmatter(raw).data.url ?? ''))
        .map((url) => url.match(/^\/(?:notes|blog)\/([^/?#]+)/)?.[1] ?? '')
        .filter((slug) => slug !== ''),
    ),
)

interface Post {
  slug: string
  title: string
  date: string
  rawDate: number
  description: string
  contributors: string
}

const posts = computed<Post[]>(() =>
  Object.entries(rawPosts)
    .map(([path, raw]) => {
      const slug = path.replace('../content/posts/', '').replace('.md', '')
      const { data } = parseFrontmatter(raw)
      const d = data.date ? new Date(`${data.date}T00:00:00`) : null
      return {
        slug,
        title: String(data.title ?? slug),
        rawDate: d?.getTime() ?? 0,
        date: d
          ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
          : '',
        description: String(data.description ?? ''),
        contributors: String(data.contributors ?? ''),
      }
    })
    .filter((post) => !pressReleaseSlugs.value.has(post.slug))
    .sort((a, b) => b.rawDate - a.rawDate),
)
</script>

<template>
  <main class="page-content">
    <section class="row row-narrow page-head" aria-labelledby="notes-title">
      <div class="row-inner">
        <div>
          <p class="eyebrow">Insights &amp; Analysis</p>
          <h1 id="notes-title">Notes</h1>
          <p class="lede">
            Insights, commentary, and perspectives on remittances, diaspora finance, sovereign
            ratings, and global development.
          </p>
        </div>
      </div>
    </section>

    <section class="row row-narrow row-stacked band-1" aria-labelledby="latest-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="latest-title" class="row-title">Latest</h2>
          <p class="row-sublabel">By Dilip Ratha and co-authors</p>
        </header>
        <div class="row-body">
          <p v-if="posts.length === 0">No posts yet. Check back soon.</p>
          <ul v-else class="entries">
            <li v-for="(post, index) in posts" :key="post.slug">
              <RouterLink :to="`/notes/${post.slug}`" class="entry">
                <p class="eyebrow">
                  <span v-if="index === 0" class="featured-tag">Featured</span>
                  <span v-if="index === 0 && post.date" class="eyebrow-divider">&middot;</span>
                  <template v-if="post.date">{{ post.date }}</template>
                </p>
                <h3 class="entry-title" :class="{ 'entry-title-featured': index === 0 }">
                  {{ post.title }}
                </h3>
                <p v-if="post.description" class="entry-text">{{ post.description }}</p>
                <p v-if="post.contributors" class="entry-byline">By {{ post.contributors }}</p>
                <span class="text-link">Read</span>
              </RouterLink>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="row row-narrow row-stacked" aria-labelledby="more-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="more-title" class="row-title">More resources</h2>
          <p class="row-sublabel">Papers, books and articles</p>
        </header>
        <div class="row-body">
          <ul class="link-rows">
            <li>
              <a
                href="https://documents1.worldbank.org/curated/en/099740408142422676/pdf/IDU184dfd61b1e135142421a20213728b2e8fa86.pdf"
                target="_blank"
                rel="noopener"
                >Leveraging Diaspora Finances for Private Capital Mobilization</a
              >
            </li>
            <li>
              <a
                href="https://foreignpolicy.com/2011/05/24/a-bond-for-the-homeland/"
                target="_blank"
                rel="noopener"
                >A Bond for the Homeland</a
              >
            </li>
            <li>
              <a
                href="https://dilipratha.com/AppData/Roaming/Microsoft/AppData/Roaming/Microsoft/Word/index_files/DiasporaBonds-JICEP.pdf"
                target="_blank"
                rel="noopener"
                >Diaspora bonds: Tapping the diaspora during difficult times.</a
              >
            </li>
            <li>
              <a
                href="https://documents1.worldbank.org/curated/en/202621468156251840/pdf/456450PUB0978010ONLY10Sept030102008.pdf"
                target="_blank"
                rel="noopener"
                >Innovative Financing for Development</a
              >
            </li>
            <li>
              <a
                href="https://dilipratha.com/AppData/Roaming/Microsoft/AppData/Roaming/Microsoft/Word/index_files/EP63.pdf"
                target="_blank"
                rel="noopener"
                >Shadow Sovereign Ratings</a
              >
            </li>
            <li>
              <a
                href="https://openknowledge.worldbank.org/handle/10986/25308"
                target="_blank"
                rel="noopener"
                >Does it cost more to issue a bond under the English law?</a
              >
            </li>
            <li>
              <a
                href="https://dilipratha.com/index_files/Beyond%20Aid.pdf"
                target="_blank"
                rel="noopener"
                >Beyond Aid: New Sources and Innovative Mechanisms for Financing Development in
                Sub-Saharan Africa</a
              >
            </li>
            <li>
              <a
                href="https://www.imf.org/external/pubs/ft/fandd/2001/03/ketkar.htm"
                target="_blank"
                rel="noopener"
                >Securitization of Future Flow Receivables: A Useful Tool for Developing
                Countries</a
              >
            </li>
            <li>
              <a
                href="https://openknowledge.worldbank.org/server/api/core/bitstreams/1645dd9e-ab89-5718-9a63-34d6045fa2df/content"
                target="_blank"
                rel="noopener"
                >Migration and Remittances Factbook 2016</a
              >
            </li>
            <li>
              <a
                href="https://documents1.worldbank.org/curated/en/721621468194077795/pdf/616360PUB0REPL0d0EPI009780821382578.pdf"
                target="_blank"
                rel="noopener"
                >Leveraging Migration for Africa: Remittances, Skills, and Investments</a
              >
            </li>
            <li>
              <a
                href="https://documents1.worldbank.org/curated/en/461021574155945177/pdf/Leveraging-Economic-Migration-for-Development-A-Briefing-for-the-World-Bank-Board.pdf"
                target="_blank"
                rel="noopener"
                >Leveraging Economic Migration for Development</a
              >
            </li>
          </ul>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.featured-tag {
  color: var(--color-terracotta);
}

.entries > li:first-child .entry {
  padding-top: 0;
}

.entries {
  border-top: none;
}

.entries > li:last-child {
  border-bottom: none;
}

section .entry-title-featured {
  font-size: 1.7rem;
  text-wrap: balance;
}
</style>
