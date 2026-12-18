<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import GrrSection from '../components/grr-section.vue'
import { OPEN_ACCESS_REPORT_PDF } from '../lib/openAccess'
import { prefetchRoute } from '../utils/prefetchRoute'

// The banner's two buttons. Wording kept here so it's easy to change.
const HERO_BUTTONS = {
  buy: 'Get the full report',
  free: 'Download free version',
}

// Publications with the Pro report put in the cart (?add=, see
// PublicationsView) and scrolled to the Professional column.
const BUY_REPORT_LINK = { path: '/publications', query: { add: 'grr-report' }, hash: '#professional' }

const heroEl = ref<HTMLElement | null>(null)
const heroBgEl = ref<HTMLElement | null>(null)

let heroTop = 0
let heroHeight = 1
let maxOffset = 0
let ticking = false

// Measured once on mount/resize rather than on every scroll frame, so the
// scroll handler never forces a synchronous layout read.
function measureHero() {
  if (!heroEl.value) return
  heroTop = heroEl.value.offsetTop
  heroHeight = heroEl.value.offsetHeight || 1
  maxOffset = heroHeight * 0.3
}

function updateParallax() {
  ticking = false
  if (!heroBgEl.value) return
  // 0 while the hero sits at the top of the viewport, 1 once it has fully
  // scrolled past. A constant (linear) rate across that whole transit means
  // the background keeps visibly moving the entire time the hero is on
  // screen - it only ever reaches maxOffset right as the hero fully exits,
  // rather than easing off (and looking like it stalled) while still
  // partway visible.
  const progress = Math.max(0, Math.min(1, (window.scrollY - heroTop) / heroHeight))
  heroBgEl.value.style.transform = `translate3d(0, ${progress * maxOffset}px, 0)`
}

function onScroll() {
  if (ticking) return
  ticking = true
  window.requestAnimationFrame(updateParallax)
}

onMounted(() => {
  measureHero()
  updateParallax()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', measureHero)
})

onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', measureHero)
})

function parseFrontmatter(raw: string): Record<string, string> {
  const fence = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!fence) return {}

  const data: Record<string, string> = {}
  for (const line of (fence[1] ?? '').split('\n')) {
    const i = line.indexOf(':')
    if (i < 1) continue
    const key = line.slice(0, i).trim()
    const value = line
      .slice(i + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '')
    if (key) data[key] = value
  }
  return data
}

const featuredPostSlug = 'to-support-nepal-waive-remittance-fees'
const featuredPostRaw = import.meta.glob('../content/posts/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>
const featuredPostData = parseFrontmatter(
  featuredPostRaw[`../content/posts/${featuredPostSlug}.md`] ?? '',
)
const featuredPostDate = featuredPostData.date
  ? new Date(`${featuredPostData.date}T00:00:00`).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  : ''

// A press release sometimes gets its own post (for its page and
// Print button - see src/content/press/*.md's own comment) - its
// src/content/press/ entry's url names that post's slug (/notes/<slug>, or
// the older /blog/<slug>), which is what excludes it here, the same way
// BlogIndex.vue excludes it from /notes: it's not a note for this card's
// purposes, even though it has a page.
const rawPressReleases = import.meta.glob('../content/press/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>
const pressReleaseSlugs = new Set(
  Object.values(rawPressReleases)
    .map((raw) => parseFrontmatter(raw).url ?? '')
    .map((url) => url.match(/^\/(?:notes|blog)\/([^/?#]+)/)?.[1] ?? '')
    .filter((slug) => slug !== ''),
)

// The most recently dated post, independent of the hand-picked
// featuredPostSlug above, so new publications surface here automatically.
const latestPost = Object.entries(featuredPostRaw)
  .map(([path, raw]) => ({
    slug: path.replace('../content/posts/', '').replace('.md', ''),
    data: parseFrontmatter(raw),
  }))
  .filter((entry) => !pressReleaseSlugs.has(entry.slug))
  .reduce((latest, entry) => {
    const entryTime = entry.data.date
      ? new Date(`${entry.data.date}T00:00:00`).getTime()
      : -Infinity
    const latestTime = latest.data.date
      ? new Date(`${latest.data.date}T00:00:00`).getTime()
      : -Infinity
    return entryTime > latestTime ? entry : latest
  })

const latestPostSlug = latestPost.slug
const latestPostData = latestPost.data
const latestPostDate = latestPostData.date
  ? new Date(`${latestPostData.date}T00:00:00`).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  : ''
</script>

<template>
  <main class="page-content">
    <section ref="heroEl" class="hero" aria-labelledby="hero-title">
      <div ref="heroBgEl" class="hero-bg" />
      <div class="hero-gradient" />
      <div class="hero-inner">
        <!-- Wording from Ratha Global's communications adviser (Dec 18). -->
        <div class="hero-box hero-box-title">
          <p class="hero-kicker">New Global Remittances Report &amp; Data Base</p>
          <h1 id="hero-title">
            Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and Rising
          </h1>
        </div>
        <div class="hero-box hero-box-text">
          <p>
            See the latest trends and forecasts on remittance flows, corridors, and costs for 218
            economies
          </p>
          <div class="hero-actions">
            <RouterLink :to="BUY_REPORT_LINK" class="button hero-action hero-action-primary">{{
              HERO_BUTTONS.buy
            }}</RouterLink>
            <a
              :href="OPEN_ACCESS_REPORT_PDF"
              class="button hero-action"
              target="_blank"
              rel="noopener"
              >{{ HERO_BUTTONS.free }}</a
            >
          </div>
        </div>
      </div>
    </section>

    <section id="highlights" class="highlights-section" aria-label="Highlights">
      <div class="highlights-grid">
        <GrrSection />

        <div class="featured-column">
          <RouterLink
            :to="`/notes/${latestPostSlug}`"
            class="card-link latest-post-card"
            aria-labelledby="latest-post-title"
            @mouseenter="prefetchRoute(`/notes/${latestPostSlug}`)"
          >
            <p class="eyebrow">
              Press release
              <span v-if="latestPostDate" class="eyebrow-divider">&middot;</span>
              {{ latestPostDate }}
            </p>
            <h2 id="latest-post-title" data-heading-group="highlights">
              {{ latestPostData.title }}
            </h2>
            <p class="featured-post-description">{{ latestPostData.description }}</p>
            <p v-if="latestPostData.contributors" class="featured-post-contributors">
              By {{ latestPostData.contributors }}
            </p>
            <span class="featured-post-cta">Read &rarr;</span>
          </RouterLink>

          <RouterLink
            :to="`/notes/${featuredPostSlug}`"
            class="card-link featured-post-card"
            aria-labelledby="featured-post-title"
            @mouseenter="prefetchRoute(`/notes/${featuredPostSlug}`)"
          >
            <p class="eyebrow">
              Featured
              <span v-if="featuredPostDate" class="eyebrow-divider">&middot;</span>
              {{ featuredPostDate }}
            </p>
            <h2 id="featured-post-title" data-heading-group="highlights">
              {{ featuredPostData.title }}
            </h2>
            <p v-if="featuredPostData.contributors" class="featured-post-contributors">
              By {{ featuredPostData.contributors }}
            </p>
            <span class="featured-post-cta">Read &rarr;</span>
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- Partnered-with section: holding off until there are more confirmed
         partners to show.
    <section class="partners-section" aria-label="Partnered with">
      <div class="partners-panel">
        <div class="partners-row">
          <p class="partners-label">Partnered with</p>
          <a
            class="partner-link"
            href="https://crosstechpayments.com"
            target="_blank"
            rel="noopener"
          >
            <img class="partner-logo" src="/crosstech-logo.png" alt="CrossTech" />
          </a>
          <a
            class="partner-link partner-link-wordmark"
            href="https://nexteraglobal.io"
            target="_blank"
            rel="noopener"
            >NEXTERA</a
          >
        </div>
      </div>
    </section>
    -->

    <section id="services" class="split-section">
      <div class="split-column">
        <h2>SERVICES</h2>
        <p>Strategic, advisory, analytic, growth and partnership services on:</p>
        <ul>
          <li>
            <RouterLink to="/solutions/remittances" @mouseenter="prefetchRoute('/solutions/remittances')">
              Remittances, Payments, and Fintechs
              <span class="split-link-arrow" aria-hidden="true">&rarr;</span>
            </RouterLink>
          </li>
          <li>
            <RouterLink
              to="/solutions/diaspora-finance"
              @mouseenter="prefetchRoute('/solutions/diaspora-finance')"
            >
              Diaspora Finances
              <span class="split-link-arrow" aria-hidden="true">&rarr;</span>
            </RouterLink>
          </li>
          <li>
            <RouterLink
              to="/solutions/structured-finance"
              @mouseenter="prefetchRoute('/solutions/structured-finance')"
            >
              Structured Finance & Guarantees
              <span class="split-link-arrow" aria-hidden="true">&rarr;</span>
            </RouterLink>
          </li>
          <li>Credit Ratings</li>
          <li>Migration, Diasporas & Development</li>
        </ul>
      </div>

      <div class="split-column">
        <h2>CLIENTS</h2>
        <ul>
          <li>Governments and central banks</li>
          <li>Commercial banks, investment banks, and credit cooperatives</li>
          <li>Remittance and payments industry</li>
          <li>Investors</li>
          <li>Multilateral development banks and financial institutions</li>
          <li>UN agencies and international organizations</li>
          <li>Foundations and philanthropic organizations</li>
        </ul>
      </div>
    </section>

    <section>
      <h2>HOW WE CAN HELP</h2>
      <div class="help-layout">
        <ul class="help-bullets">
          <li>
            <strong>Facilitation of remittances and payments:</strong> data and analytics, Global
            Remittances Report and databases, supporting the remittances and payments industry
          </li>
          <li>
            <strong
              >Capital market access, stronger credit profiles, and credit enhancement:</strong
            >
            diaspora bonds, future-flow securitization and guarantees, blended finance, and
            co-funding; leveraging predictable cash flows such as remittances; where, when and how
            to issue, register and list bonds
          </li>
          <li>
            <strong>Sovereign ratings:</strong> models to estimate shadow sovereign ratings where
            none exist or are outdated
          </li>
          <li>
            <strong>Partnerships:</strong> a global network of central banks, money transfer
            operators, investors and fintechs
          </li>
        </ul>
        <div class="help-featured">
          <h3>Data and analytics</h3>
          <p>
            We provide authoritative datasets on remittance flows and diaspora savings, including
            time-series and bilateral data for 200 countries. We also produce Global Finance
            Factsheets for all countries, and prepare reports, projections, and policy briefs
            tailored to clients&rsquo; needs.
          </p>
          <img class="help-featured-graph" src="/rg_graph.png" alt="" />
        </div>
      </div>
    </section>

    <section>
      <h2>WHO WE ARE</h2>
      <div class="who-we-are-layout">
        <div class="who-we-are-text">
          <p>
            <!-- Ratha Global is a global development finance advisory and research firm dedicated to mobilizing finance for emerging and developing economies. We combine original research, authoritative global data, deep market experience, and a worldwide network to develop innovative financing solutions and partnerships for governments, financial institutions, development agencies, investors, and fintech companies. -->
            Ratha Global is an advisory and research firm dedicated to mobilizing financing for
            emerging and developing economies. We combine original research, authoritative data,
            deep market experience and a worldwide network to design innovative financing solutions
            and build effective partnerships.
          </p>

          <p>
            Ratha Global builds on the pioneering work of its founder,
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="https://www.linkedin.com/in/dilipratha/"
              >Dilip Ratha</a
            >, whose career spans more than three decades in the World Bank, MIGA, investment
            banking, and academia. He helped mainstream remittances in the global development
            agenda. He pioneered the implementation of diaspora bonds and advocated future-flow
            securitization as a market-based approach to mobilizing capital when conventional market
            access is constrained, and was among the first to systematically estimate South-South
            flows of foreign direct investment, remittances, and migration. Recognizing the role
            credit ratings play in capital market access, he has also built models to predict
            sovereign ratings for countries that lack them or have outdated ones. He draws on his
            extensive research on bond spreads to guide issuers where, when, and how to issue,
            register and list bonds.
          </p>

          <p>
            Building on this foundation, Ratha Global advises clients on remittances, diaspora
            bonds, structured finance, and guarantees. The firm maintains authoritative datasets on
            remittance flows and diaspora savings, including time-series and bilateral remittance
            data covering some 200 countries, helping clients leverage predictable cash flows,
            strengthen credit profiles, mitigate risk, and connect development priorities with the
            requirements of international capital markets.
          </p>

          <p>
            Ratha Global draws on an extensive global network of policymakers, central banks, money
            transfer operators, investment bankers, investors, development practitioners, and
            fintech innovators to bridge development policy and private finance, turning knowledge
            and innovative ideas into actionable financing and development solutions and
            international partnerships.
          </p>
        </div>

        <aside class="who-we-are-sidebar">
          <div class="who-we-are-portrait-wrap">
            <span class="who-we-are-portrait-caption">Founder & CEO Dilip Ratha</span>
            <img class="who-we-are-portrait" src="/dilip_ratha_portrait.png" alt="Dilip Ratha" />
          </div>
          <a
            class="who-we-are-press"
            href="https://www.nytimes.com/2008/03/17/world/asia/17remit.html"
            target="_blank"
            rel="noopener"
          >
            <span class="who-we-are-press-header">
              <img class="who-we-are-press-logo" src="/nyt_logo.png" alt="The New York Times" />
              <span class="who-we-are-press-title">World Banker and His Cash Return Home</span>
            </span>
            <span class="who-we-are-press-desc">
              Jason DeParle's March 2008 profile on his work bringing remittances into the global
              development agenda.
            </span>
          </a>
        </aside>
      </div>
    </section>

    <section>
      <h2>RESOURCES</h2>
      <div class="link-buttons">
        <a
          class="link-button"
          href="https://www.ted.com/talks/dilip_ratha_the_hidden_force_in_global_economics_sending_money_home"
          target="_blank"
          rel="noopener"
        >
          <img class="link-button-thumb" src="/ted_thumb.png" alt="TED" />
          <span>TED Talk on Remittances and Diaspora Bonds</span>
        </a>
        <a
          class="link-button"
          href="https://www.miga.org/sites/default/files/2023-12/MarketFinance_MIGA.pdf"
          target="_blank"
          rel="noopener"
        >
          <img class="link-button-thumb" src="/miga_link.png" alt="MIGA" />
          <span>Market Finance for Development</span>
        </a>
        <a
          class="link-button"
          href="https://documents1.worldbank.org/curated/en/202621468156251840/pdf/456450PUB0978010ONLY10Sept030102008.pdf"
          target="_blank"
          rel="noopener"
        >
          <img class="link-button-thumb" src="/innovative_financing.png" alt="" />
          <span>Innovative Financing for Development</span>
        </a>
      </div>
      <div class="resources-more-link">
        <a
          class="resources-more-cta"
          href="https://scholar.google.com/citations?user=9Y4tm18AAAAJ&hl=en"
          target="_blank"
          rel="noopener"
        >
          <img class="resources-more-icon" src="/scholar_thumb.png" alt="" />
          Research and Policy Resources
        </a>
        <RouterLink class="resources-more-cta" to="/notes" @mouseenter="prefetchRoute('/notes')">
          <img class="resources-more-icon" src="/ratha_global_new_no_border.png" alt="" />
          Notes
        </RouterLink>
      </div>
    </section>

    <section id="contact">
      <h2>CONTACT</h2>
      <div class="contact-columns">
        <div class="contact-column">
          <h3>
            <RouterLink to="/subscribe#pricing-title">Subscribe to data & reports</RouterLink>
          </h3>
          <p>
            Regular and customized data, reports, analysis, projections and strategic briefs from
            Ratha Global.
          </p>
        </div>

        <div class="contact-column">
          <h3>Book a consultation</h3>
          <p>
            Reach out for advisory work on remittances, diaspora bonds, structured finance, and
            guarantees.
          </p>
        </div>

        <div class="contact-column">
          <h3>Media and Speaking requests</h3>
          <p>Contact Dilip Ratha for keynote presentations or media interviews.</p>
        </div>
      </div>

      <p>
        For all of the above, email
        <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>.
      </p>
    </section>
  </main>
</template>

<style scoped>
.highlights-section {
  position: relative;
  z-index: 1;
  width: 100vw;
  max-width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  padding: 0;
  /* Opaque (not the usual translucent indigo wash) so it fully covers the
     growth vine passing behind it, instead of just tinting it - letting the
     section use the space the vine would otherwise need as a gutter. */
  background: #e9e6df;
  border-bottom: 2px solid var(--color-moss);
  /* The side inset for both cards, used on both their left and right edges
     so each card's content is evenly spaced. Padding lives on
     the cards themselves, not this grid, so each card's own box - and so
     its hover highlight and divider border - reaches the section's true
     edges instead of stopping at an outer wrapper's padding. Only one step
     up from here (at 1440px) so the value changes monotonically with width
     instead of dipping in between two separate breakpoints. */
  --highlights-inset: 5vw;
}

@media (min-width: 1440px) {
  .highlights-section {
    --highlights-inset: 6vw;
  }
}

.highlights-grid {
  display: grid;
  /* highlights-section spans the full 100vw, so this ratio is directly
     the two columns' share of the site's width: 1/2 : 1/2. */
  grid-template-columns: 1fr 1fr;
  align-items: stretch;
}

.highlights-grid :deep(.grr-card) {
  order: 1;
  padding: 2.5rem calc(var(--highlights-inset) + 1.75rem);
}

.featured-column {
  display: flex;
  flex-direction: column;
  order: 2;
}

/* Both halves carry the full padding themselves (same as the single
   featured card did before the split) - the column adds none of its
   own, so the two never stack their padding on top of each other. Top
   and bottom padding match each other on each card (and between the
   two cards), rather than the outer edges and the shared inner edge
   using different values. */
.latest-post-card,
.featured-post-card {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 1.75rem calc(var(--highlights-inset) + 1.75rem);
  box-shadow: 0 0 0 rgba(0, 0, 0, 0);
  transition:
    background 0.3s ease,
    box-shadow 0.3s ease;
}

/* Each card now sizes to its own content (the featured card has much
   less of it - no description or contributor line - so it naturally
   comes out shorter) rather than being forced into an exact 3:2 split.
   The flex-grow values only come into play if the column's stretched
   height leaves extra room beyond what the two cards' content needs,
   in which case that leftover is still shared 3:2 between them. */
.latest-post-card {
  flex: 3 1 auto;
  border-bottom: 1px solid rgba(168, 137, 88, 0.35);
}

.featured-post-card {
  flex: 2 1 auto;
}

@media (min-width: 1025px) {
  /* No narrower padding on the shared inner edge here: each card keeps the
     same inset on both sides, so its content sits evenly inside its own
     box (and its hover highlight) instead of hugging the divider. */
  .featured-column {
    /* Pulled 1px into the GRR card (instead of just abutting it) so a
       sub-pixel rounding gap between the two auto-sized grid items can
       never leave a hairline sliver of undarkened background showing when
       GRR, not this column, is the one being hovered. */
    margin-left: -1px;
    border-left: 1px solid rgba(168, 137, 88, 0.35);
  }
}

.latest-post-card:hover,
.latest-post-card:focus-visible,
.featured-post-card:hover,
.featured-post-card:focus-visible {
  z-index: 2;
  background: rgba(36, 59, 83, 0.12);
  box-shadow:
    0 1px 1px rgba(0, 0, 0, 0.04),
    0 3px 8px rgba(0, 0, 0, 0.07),
    0 10px 20px rgba(0, 0, 0, 0.09);
}

.latest-post-card h2,
.featured-post-card h2 {
  align-self: flex-start;
  margin-bottom: 0.4rem;
}

.featured-post-description {
  margin-top: 0.4rem;
  margin-bottom: 0;
  color: var(--color-ink);
}

.featured-post-contributors {
  margin-top: 0.4rem;
  margin-bottom: 0;
  font-style: italic;
}

.featured-post-cta {
  /* A fixed gap below the content, rather than margin-top: auto pushing
     it all the way to the bottom of each card's allotted flex space -
     that stretch was both over-widening the heading-to-button gap and
     leaving the top card's button sitting flush against its bottom
     edge. Any leftover vertical space now falls below the button. */
  display: inline-block;
  margin-top: 0.85rem;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.latest-post-card:hover .featured-post-cta,
.latest-post-card:focus-visible .featured-post-cta,
.featured-post-card:hover .featured-post-cta,
.featured-post-card:focus-visible .featured-post-cta {
  transform: translateX(6px);
}

@media (max-width: 1024px) {
  .highlights-grid {
    grid-template-columns: 1fr;
  }

  .featured-column {
    /* See the matching comment on the desktop border-left: pulls the
       divider up into GRR's box so no sub-pixel gap can show through. */
    margin-top: -1px;
    border-top: 1px solid rgba(168, 137, 88, 0.35);
  }

  .latest-post-card {
    padding-top: 1rem;
  }
}

.help-layout {
  display: grid;
  grid-template-columns: 1fr 1.2fr;
  gap: 2.5rem;
  align-items: stretch;
}

.help-bullets {
  margin: 0;
}

.help-bullets li {
  margin-bottom: 1.1rem;
  line-height: 1.6;
  color: var(--color-ink);
}

.help-bullets strong {
  color: var(--color-indigo);
}

.help-featured {
  padding: 1.75rem 2rem;
  background: rgba(36, 59, 83, 0.05);
}

.help-featured h3 {
  margin: 0 0 0.5rem;
}

.help-featured p {
  margin: 0;
  color: var(--color-ink);
  line-height: 1.6;
}

.help-featured-graph {
  display: block;
  width: 100%;
  height: auto;
  margin-top: 1.5rem;
}

@media (max-width: 640px) {
  .help-layout {
    grid-template-columns: 1fr;
    gap: 1.5rem;
  }
}

.who-we-are-layout {
  display: flex;
  align-items: flex-start;
  gap: 1.75rem;
}

.who-we-are-text {
  flex: 1 1 auto;
  min-width: 0;
}

.who-we-are-sidebar {
  position: sticky;
  top: 6rem;
  flex: 0 0 auto;
  width: 220px;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-bottom: 2.5rem;
}

.who-we-are-portrait {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  border: 1px solid rgba(168, 137, 88, 0.35);
}

.who-we-are-portrait-caption {
  display: block;
  margin-bottom: 0.2rem;
  color: var(--color-moss);
  font-size: 0.82rem;
  text-align: right;
}

.who-we-are-press {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  text-decoration: none;
  line-height: 1.4;
}

.who-we-are-press-header {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.who-we-are-press-logo {
  height: 32px;
  width: auto;
  flex-shrink: 0;
  opacity: 0.82;
}

.who-we-are-press-title {
  font-family: var(--font-serif);
  font-weight: 700;
  font-size: 1rem;
  color: var(--color-indigo);
  transition: color 0.2s ease;
}

.who-we-are-press-desc {
  color: var(--color-moss);
  font-size: 0.82rem;
}

.who-we-are-press:hover .who-we-are-press-title,
.who-we-are-press:focus-visible .who-we-are-press-title {
  color: var(--color-terracotta);
}

@media (max-width: 640px) {
  .who-we-are-layout {
    flex-direction: column;
    align-items: center;
    gap: 1.25rem;
  }

  .who-we-are-sidebar {
    position: static;
    width: 100%;
    max-width: 260px;
    margin: 0 auto;
  }
}

.partners-section {
  padding-top: 4.5rem;
  padding-bottom: 1rem;
}

.partners-panel {
  padding: 1.75rem 2rem;
  background: rgba(36, 59, 83, 0.05);
}

.partners-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1.5rem 2.5rem;
}

.partners-label {
  margin: 0;
  color: var(--color-moss);
  font-size: 0.85rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.partner-link {
  display: inline-flex;
  align-items: center;
  filter: grayscale(1);
  opacity: 0.72;
  transition:
    filter 0.25s ease,
    opacity 0.25s ease,
    color 0.25s ease;
}

.partner-link:hover,
.partner-link:focus-visible {
  filter: grayscale(0);
  opacity: 1;
}

.partner-logo {
  display: block;
  height: 2.2rem;
  width: auto;
}

.partner-link-wordmark {
  font-family: var(--font-serif);
  font-size: 1.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--color-indigo);
  text-decoration: none;
}

.partner-link-wordmark:hover,
.partner-link-wordmark:focus-visible {
  color: var(--color-terracotta);
}

.split-section {
  display: flex;
  justify-content: space-between;
  gap: 2rem;
  flex-wrap: wrap;
  padding-top: 7rem;
}

.split-column {
  flex: 0 1 auto;
  max-width: 46%;
  min-width: 220px;
}

/* A bare bullet list was the flattest spot on the page - a small solid dot
   in a single accent color gives it rhythm without competing with the text
   the way the rotating numbered badges did. */
.split-column ul {
  list-style: none;
  padding-left: 0;
}

.split-column li {
  display: flex;
  align-items: baseline;
  gap: 0.9rem;
}

.split-column li::before {
  content: '';
  flex: 0 0 auto;
  align-self: center;
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: var(--color-terracotta);
}

/* The three linked services get a quieter, editorial treatment - no
   always-on browser underline, just a color shift and an underline that
   grows in on hover, echoing the terracotta bullet dot beside them. */
.split-column li a {
  color: var(--color-indigo);
  text-decoration: none;
  border-bottom: 1px solid transparent;
  transition:
    color 0.2s ease,
    border-color 0.2s ease;
}

.split-column li a:hover,
.split-column li a:focus-visible {
  color: var(--color-terracotta);
  border-bottom-color: var(--color-terracotta);
}

.split-link-arrow {
  display: inline-block;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.split-column li a:hover .split-link-arrow,
.split-column li a:focus-visible .split-link-arrow {
  transform: translateX(4px);
}

@media (max-width: 640px) {
  .split-section {
    flex-direction: column;
    gap: 2.5rem;
  }

  .split-column {
    max-width: none;
  }
}

.link-buttons {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
  margin-top: 0.5rem;
}

/* A 2-column grid (matching .link-buttons' approach above) rather than an
   unstretched flex row - flex row with a capped basis left these two tiles
   small and adrift in mostly-empty space, reading as an afterthought next
   to the full-width card grid above instead of its natural continuation. */
.resources-more-link {
  display: flex;
  gap: 1.5rem;
  margin-top: 1.75rem;
}

.resources-more-cta {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 1.1rem 1.5rem;
  color: var(--color-indigo);
  text-decoration: none;
  background: rgba(36, 59, 83, 0.05);
  transition:
    background 0.3s ease,
    color 0.2s ease;
}

.resources-more-icon {
  height: 1.5rem;
  width: auto;
}

.resources-more-cta:hover,
.resources-more-cta:focus-visible {
  background: rgba(36, 59, 83, 0.12);
  color: var(--color-terracotta);
}

.resources-more-cta::after {
  content: '\2192';
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.resources-more-cta:hover::after,
.resources-more-cta:focus-visible::after {
  transform: translateX(4px);
}

.link-button {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  overflow: hidden;
  aspect-ratio: 1;
  padding: 1.5rem;
  border: 1px solid rgba(168, 137, 88, 0.35);
  border-radius: 0;
  color: #fff;
  text-decoration: none;
  text-align: center;
  font-weight: 400;
  transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.link-button::before,
.link-button::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.link-button::before {
  background: linear-gradient(
    135deg,
    rgba(36, 59, 83, 0.4) 0%,
    rgba(23, 41, 52, 0.44) 25%,
    rgba(17, 23, 22, 0.52) 55%,
    rgba(17, 23, 22, 0.6) 80%,
    rgba(17, 23, 22, 0.68) 100%
  );
  backdrop-filter: saturate(150%);
  -webkit-backdrop-filter: saturate(150%);
}

.link-button::after {
  background: linear-gradient(
    135deg,
    rgba(36, 59, 83, 0.35) 0%,
    rgba(23, 41, 52, 0.4) 25%,
    rgba(17, 23, 22, 0.55) 55%,
    rgba(17, 23, 22, 0.68) 80%,
    rgba(17, 23, 22, 0.8) 100%
  );
  backdrop-filter: blur(0.5px) saturate(70%);
  -webkit-backdrop-filter: blur(0.5px) saturate(70%);
  opacity: 0;
  transition: opacity 0.4s ease;
}

.link-button span {
  position: relative;
  z-index: 2;
  transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.link-button:focus-visible {
  transform: translateY(-4px);
}

.link-button:focus-visible::after {
  opacity: 1;
}

.link-button:focus-visible span {
  transform: translateY(-2px);
  color: color-mix(in srgb, var(--color-saffron) 55%, white);
}

.link-button:focus-visible .link-button-thumb {
  transform: scale(1.06);
}

@media (hover: hover) {
  .link-button:hover {
    transform: translateY(-4px);
  }

  .link-button:hover::after {
    opacity: 1;
  }

  .link-button:hover span {
    transform: translateY(-2px);
    color: color-mix(in srgb, var(--color-saffron) 55%, white);
  }

  .link-button:hover .link-button-thumb {
    transform: scale(1.06);
  }
}

.link-button-thumb {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border-radius: 0;
  object-fit: cover;
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

.link-button-thumb-books {
  object-position: center 30%;
}

.contact-columns {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin-bottom: 3rem;
}

#contact > p {
  text-align: center;
}

.contact-column {
  padding: 0 2rem;
}

.contact-column h3 {
  margin-bottom: 0.35rem;
}

.contact-column h3 a {
  color: var(--color-indigo);
  text-decoration: none;
  border-bottom: 1px solid transparent;
  transition:
    color 0.2s ease,
    border-color 0.2s ease;
}

.contact-column h3 a:hover,
.contact-column h3 a:focus-visible {
  color: var(--color-terracotta);
  border-bottom-color: var(--color-terracotta);
}

.contact-column:first-child {
  padding-left: 0;
}

.contact-column:last-child {
  padding-right: 0;
}

.contact-column + .contact-column {
  border-left: 1px solid rgba(168, 137, 88, 0.35);
}

@media (max-width: 900px) {
  .link-buttons {
    grid-template-columns: 1fr;
    gap: 0.75rem;
  }

  .resources-more-link {
    flex-direction: column;
    gap: 0.75rem;
  }

  .link-button {
    aspect-ratio: auto;
    height: 110px;
    width: 100%;
    align-items: flex-end;
    justify-content: center;
    padding: 1rem;
    text-align: center;
  }

  .contact-columns {
    grid-template-columns: 1fr;
  }

  .contact-column {
    padding: 1.5rem 0 0;
  }

  .contact-column:first-child {
    padding-top: 0;
  }

  .contact-column + .contact-column {
    border-left: none;
    border-top: 1px solid rgba(168, 137, 88, 0.35);
  }
}

.hero {
  position: relative;
  overflow: hidden;
  width: 100vw;
  max-width: 100vw;
  margin-top: calc(-1rem - var(--frontmatter-height, 0px));
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  /* 62vh, but never so short that the text can't fit (a phone held
     sideways is only ~390px tall). */
  min-height: calc(max(62vh, 20rem) + 1rem + var(--frontmatter-height, 0px));
  padding: 0;
  color: var(--color-paper);
  --hero-left-inset: 2.5rem;
}

.hero-inner {
  position: absolute;
  top: calc(1rem + var(--frontmatter-height, 0px));
  right: 1rem;
  bottom: 1rem;
  left: var(--hero-left-inset);
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 1.75rem;
  max-width: 90rem;
  margin: 0 auto;
}

.hero-bg {
  position: absolute;
  top: -32%;
  bottom: -32%;
  left: 0;
  right: 0;
  z-index: 0;
  background-image: url('/flags_on_sky.jpg');
  background-position: center;
  background-size: cover;
  background-repeat: no-repeat;
  will-change: transform;
}

.hero-gradient {
  /* A flat baseline tint covers the entire banner (second background,
     underneath) so no part of the photo is left uncovered. Layered on top
     of it, a stronger fade - sized and anchored the same way the text
     starts flush at the hero's true left edge, reaching past wherever the
     text actually ends up - darkens specifically behind the text, easing
     down to exactly the baseline tint so the handoff between the two
     layers is invisible. */
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background-image:
    linear-gradient(
      90deg,
      rgba(23, 33, 31, 0.8) 0%,
      rgba(23, 33, 31, 0.5) 55%,
      rgba(23, 33, 31, 0) 100%
    ),
    linear-gradient(rgba(23, 33, 31, 0.3), rgba(23, 33, 31, 0.3));
  background-repeat: no-repeat, no-repeat;
  background-size:
    min(
        100%,
        calc(
          max(var(--hero-left-inset), (100vw - 1rem - 90rem + var(--hero-left-inset)) / 2) +
            var(--hero-text-width) + 5rem
        )
      )
      100%,
    100% 100%;
}

.hero h1,
.hero p {
  color: var(--color-paper);
}

.hero-box {
  width: 100%;
  max-width: var(--hero-text-width);
  text-align: left;
}

.hero-box h1,
.hero-box p {
  margin: 0;
}

/* The hero is a share of the viewport's height (62vh), so the text scales
   with height too, not just width: on a laptop with Windows display
   scaling at 125-150% the browser reports a wide but short viewport (e.g.
   1536x730), and full-size text would fill most of the banner. Each size
   reaches its full value only on a tall enough screen. */
.hero {
  --hero-text-width: clamp(560px, 76vh, 680px);
}

.hero-box-title h1 {
  /* Smaller than the old one-line tagline's size: this headline (the
     report's title) runs about 85 characters. */
  font-size: clamp(1.8rem, 4.6vh, 2.7rem);
  line-height: 1.15;
}

.hero-box-text {
  margin-left: 2.5rem;
  max-width: calc(var(--hero-text-width) - 2.5rem);
}

.hero-box-text p {
  font-size: clamp(1.1rem, 2.75vh, 1.55rem);
  line-height: 1.35;
}

/* The small line above the headline: same uppercase, letter-spaced
   treatment as the site's .eyebrow labels, in the hero's light text. */
.hero .hero-kicker {
  margin: 0 0 0.6rem;
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: clamp(0.8rem, 1.8vh, 0.95rem);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 1.25rem;
}

/* Paper-on-dark outline button; the first is filled terracotta, like the
   site's other primary buttons. */
.hero-action {
  border-color: var(--color-paper);
  /* Without backdrop-filter, a darker tint keeps the text readable over
     the photo. */
  background: rgba(23, 33, 31, 0.45);
  color: var(--color-paper);
  font-weight: 700;
}

.hero-action:hover,
.hero-action:focus-visible {
  color: var(--color-paper);
  background: rgba(23, 33, 31, 0.6);
}

/* Frosted glass: a light tint over the blurred banner behind it. */
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .hero-action {
    background: rgba(243, 239, 230, 0.16);
    -webkit-backdrop-filter: blur(10px) saturate(140%);
    backdrop-filter: blur(10px) saturate(140%);
  }

  .hero-action:hover,
  .hero-action:focus-visible {
    background: rgba(243, 239, 230, 0.26);
  }
}

.hero-action-primary {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
}

.hero-action-primary:hover,
.hero-action-primary:focus-visible {
  background: #a24e38;
}

@media (min-width: 1440px) {
  .hero {
    --hero-text-width: clamp(560px, 80vh, 820px);
  }

  .hero-box-title h1 {
    font-size: clamp(1.8rem, 4.6vh, 3.1rem);
  }

  .hero-box-text p {
    font-size: clamp(1.1rem, 2.75vh, 1.8rem);
  }
}

@media (max-width: 640px) {
  .hero {
    /* Room on both sides of the text rather than running it edge to edge. */
    --hero-text-width: min(calc(100vw - 3rem), 480px);
    --hero-left-inset: 1.5rem;
    min-height: calc(66vh + 1rem + var(--frontmatter-height, 0px));
  }

  .hero-inner {
    right: 1.5rem;
    bottom: 0.5rem;
    align-items: center;
    gap: 1rem;
  }

  .hero-box-title h1 {
    font-size: clamp(1.6rem, 1.3rem + 1.6vw, 2rem);
    line-height: 1.2;
  }

  .hero-box-text {
    margin-left: 0;
    max-width: var(--hero-text-width);
  }

  .hero-box-text p {
    font-size: clamp(1.05rem, 0.9rem + 0.8vw, 1.25rem);
    line-height: 1.45;
  }

  .hero-actions {
    margin-top: 1rem;
  }
}

</style>
