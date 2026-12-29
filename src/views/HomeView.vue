<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { prefetchRoute } from '../utils/prefetchRoute'

// The banner's button. Wording kept here so it's easy to change. `short`
// is shown until the card is wide enough for the full label (see
// .hero-buy-full).
const HERO_BUTTON = {
  label: 'Get the Report and Data',
  short: 'Get the Report',
}

// Shown when the buy button is hovered or focused: a small label, then
// the text.
const HERO_BUY_TIP_TITLE = 'Global Remittances Report Pro (GRR Pro)'
const HERO_BUY_TIP =
  'The full December 2026 report, with 2026 estimates and a 2027 forecast: global and regional trends, country outlooks, risks and vulnerabilities, \u201cconduit effects,\u201d parallel-market premiums, diaspora savings, potential issuers of diaspora bonds, and inward and outward remittances for the 10 largest recipients and senders.'

// The report cover on the banner's right. Off for now; set true to bring
// it back (its styles are kept). The photo shows in its place.
const SHOW_HERO_COVER = false

// The colour of the card over the photo: 'paper', the page colour with
// ink text, or 'indigo', the theme's primary with page-coloured text.
// Dark themes always use the page colour, as their primary is light.
const HERO_CARD: 'paper' | 'indigo' = 'indigo'

// The second action beside the button: the launch event recording.
// `short` is shown on the narrowest screens, where both buttons have to
// share one row; screen readers always get the full label.
const HERO_WATCH = {
  label: 'Watch the Launch Event',
  short: 'Launch Event',
  to: '/launch-event/recording',
}

// Publications, at the Pro report's card: its price and Buy Now button.
const BUY_REPORT_LINK = {
  path: '/publications',
  hash: '#grr-report',
}

// The first highlight: the report's headline numbers, as the December 16
// news release gives them (content/posts/remittances-hit-record-highs-2026.md
// and its table). Update with each edition.
const NEWS_RELEASE = {
  to: '/notes/remittances-hit-record-highs-2026',
  date: 'December 16, 2026',
  title: 'Remittances Hit Record Highs in 2026',
  figures: [
    { value: '$1.16tn', label: 'Worldwide in 2026, up 8.4%' },
    { value: '$910bn', label: 'To low- and middle-income countries, up 9.3%' },
    { value: '+4.3%', label: 'Forecast growth in 2027' },
  ],
}

// The page's lists, kept here so the wording is easy to change.
const SERVICES: { name: string; to?: string }[] = [
  { name: 'Remittances & Payments', to: '/solutions/remittances' },
  { name: 'Diaspora Bonds & Finance', to: '/solutions/diaspora-finance' },
  { name: 'Structured Finance & Guarantees', to: '/solutions/structured-finance' },
  { name: 'Credit Ratings', to: '/solutions/credit-ratings' },
  { name: 'Migration & Development', to: '/solutions/migration-development' },
]

const CLIENTS = [
  'Governments and central banks',
  'Commercial banks, investment banks, and credit cooperatives',
  'Remittance and payments industry',
  'Investors',
  'Multilateral development banks and financial institutions',
  'UN agencies and international organizations',
  'Foundations and philanthropic organizations',
]

const HELP = [
  {
    title: 'Facilitation of Remittances and Payments',
    text: 'Data and analytics, Global Remittances Report and databases, supporting the remittances and payments industry.',
  },
  {
    title: 'Capital Market Access, Stronger Credit Profiles, and Credit Enhancement',
    text: 'Diaspora bonds, future-flow securitization and guarantees, blended finance, and co-funding; leveraging predictable cash flows such as remittances; where, when and how to issue, register and list bonds.',
  },
  {
    title: 'Sovereign Ratings',
    text: 'Models to estimate shadow sovereign ratings where none exist or are outdated.',
  },
  {
    title: 'Partnerships',
    text: 'A global network of central banks, money transfer operators, investors and fintechs.',
  },
]

const RESOURCES = [
  {
    kind: 'TED Talk',
    title: 'Remittances and Diaspora Bonds',
    href: 'https://www.ted.com/talks/dilip_ratha_the_hidden_force_in_global_economics_sending_money_home',
    image: '/ted_thumb.png',
  },
  {
    kind: 'MIGA',
    title: 'Market Finance for Development',
    href: 'https://www.miga.org/sites/default/files/2023-12/MarketFinance_MIGA.pdf',
    image: '/miga_link.png',
  },
  {
    kind: 'World Bank',
    title: 'Innovative Financing for Development',
    href: 'https://documents1.worldbank.org/curated/en/202621468156251840/pdf/456450PUB0978010ONLY10Sept030102008.pdf',
    image: '/innovative_financing.png',
  },
]

const heroEl = ref<HTMLElement | null>(null)
const heroBgEl = ref<HTMLElement | null>(null)

let ticking = false

// The photo drifts down as the page scrolls, at a constant rate over the
// whole time the hero is on screen - from its top entering at the bottom of
// the viewport to its bottom leaving at the top - wherever the hero starts
// on the page and on every screen size. Read from the hero's live position
// once per animation frame, so it stays right after fonts, images or a
// resize move things; the photo overhangs its frame by 38% top and bottom
// (.hero-bg), and moves at most 36% of the frame's height either way. On
// phones, where the photo is a band above the card, only 7% and 6%: a
// bigger overhang would zoom the photo in to a single flag.
const PHONE_QUERY = '(max-width: 760px)'

function updateParallax() {
  ticking = false
  if (!heroEl.value || !heroBgEl.value) return
  const rect = heroEl.value.getBoundingClientRect()
  const frame = heroBgEl.value.parentElement?.getBoundingClientRect().height ?? rect.height
  const travel = window.matchMedia(PHONE_QUERY).matches ? 0.06 : 0.36
  const viewport = window.innerHeight || document.documentElement.clientHeight
  const progress = Math.max(0, Math.min(1, (viewport - rect.top) / (viewport + rect.height || 1)))
  const offset = (progress - 0.5) * 2 * frame * travel
  heroBgEl.value.style.transform = `translate3d(0, ${offset}px, 0)`
}

function onScroll() {
  if (ticking) return
  ticking = true
  window.requestAnimationFrame(updateParallax)
}

onMounted(() => {
  updateParallax()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
})

onUnmounted(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('resize', onScroll)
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
    <section ref="heroEl" :class="['hero', `hero-card-${HERO_CARD}`]" aria-labelledby="hero-title">
      <div class="hero-photo" aria-hidden="true">
        <div ref="heroBgEl" class="hero-bg" />
      </div>
      <div class="hero-scrim" aria-hidden="true" />
      <div class="hero-grain" aria-hidden="true" />
      <div class="hero-text">
        <div class="hero-pane">
          <!-- Wording from Ratha Global's communications adviser (Dec 18). -->
          <p class="eyebrow hero-kicker">New Global Remittances Report &amp; Database</p>
          <h1 id="hero-title">
            Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and Rising
          </h1>
          <p class="hero-sub">
            Find the latest trends and forecasts on remittance flows, corridors, and costs for 218
            economies
          </p>
          <div class="hero-actions">
            <span class="hero-buy-wrap">
              <RouterLink
                :to="BUY_REPORT_LINK"
                class="hero-btn hero-btn-primary hero-buy"
                aria-describedby="hero-buy-tip"
                ><span class="hero-buy-full">{{ HERO_BUTTON.label }}</span
                ><span class="hero-buy-short">{{ HERO_BUTTON.short }}</span
                ><span class="hero-btn-arrow" aria-hidden="true">&rarr;</span></RouterLink
              >
              <span id="hero-buy-tip" role="tooltip" class="hero-tip">
                <span class="hero-tip-box">
                  <span class="hero-tip-title">{{ HERO_BUY_TIP_TITLE }}</span>
                  <span class="hero-tip-text">{{ HERO_BUY_TIP }}</span>
                </span>
              </span>
            </span>
            <RouterLink
              :to="HERO_WATCH.to"
              class="hero-btn hero-btn-outline"
              :aria-label="HERO_WATCH.label"
              @mouseenter="prefetchRoute(HERO_WATCH.to)"
            >
              <svg class="hero-btn-play" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M3 1.8v8.4L10 6z" fill="currentColor" />
              </svg>
              <span class="hero-label-full" aria-hidden="true">{{ HERO_WATCH.label }}</span>
              <span class="hero-label-short" aria-hidden="true">{{ HERO_WATCH.short }}</span>
            </RouterLink>
          </div>
        </div>
      </div>

      <div v-if="SHOW_HERO_COVER" class="hero-visual" aria-hidden="true">
        <RouterLink to="/publications" class="hero-cover" tabindex="-1">
          <img src="/images/publications/open-access-cover.jpg" width="935" height="1210" alt="" />
        </RouterLink>
      </div>
    </section>

    <section id="highlights" class="highlights-section" aria-label="Highlights">
      <div class="highlights-grid">
        <RouterLink
          :to="NEWS_RELEASE.to"
          class="card-link highlight highlight-post highlight-lead"
          aria-labelledby="news-numbers-title"
          @mouseenter="prefetchRoute(NEWS_RELEASE.to)"
        >
          <p class="eyebrow">
            <span class="highlight-lead-tag">Press release</span>
            <span class="eyebrow-divider">&middot;</span>
            {{ NEWS_RELEASE.date }}
          </p>
          <h2 id="news-numbers-title" class="highlight-title highlight-lead-title">
            {{ NEWS_RELEASE.title }}
          </h2>
          <ul class="lead-figures">
            <li v-for="figure in NEWS_RELEASE.figures" :key="figure.value" class="lead-figure">
              <span class="lead-figure-value">{{ figure.value }}</span>
              <span class="lead-figure-label">{{ figure.label }}</span>
            </li>
          </ul>
          <span class="text-link highlight-cta">Read the Newest Release</span>
        </RouterLink>

        <RouterLink
          :to="`/notes/${latestPostSlug}`"
          class="card-link highlight highlight-post"
          aria-labelledby="latest-post-title"
          @mouseenter="prefetchRoute(`/notes/${latestPostSlug}`)"
        >
          <p class="eyebrow">
            Latest note
            <span v-if="latestPostDate" class="eyebrow-divider">&middot;</span>
            {{ latestPostDate }}
          </p>
          <h2 id="latest-post-title" class="highlight-title">{{ latestPostData.title }}</h2>
          <p class="highlight-text">{{ latestPostData.description }}</p>
          <p v-if="latestPostData.contributors" class="highlight-byline">
            By {{ latestPostData.contributors }}
          </p>
          <span class="text-link highlight-cta">Read</span>
        </RouterLink>

        <RouterLink
          :to="`/notes/${featuredPostSlug}`"
          class="card-link highlight highlight-post"
          aria-labelledby="featured-post-title"
          @mouseenter="prefetchRoute(`/notes/${featuredPostSlug}`)"
        >
          <p class="eyebrow">
            Featured
            <span v-if="featuredPostDate" class="eyebrow-divider">&middot;</span>
            {{ featuredPostDate }}
          </p>
          <h2 id="featured-post-title" class="highlight-title">{{ featuredPostData.title }}</h2>
          <p v-if="featuredPostData.contributors" class="highlight-byline">
            By {{ featuredPostData.contributors }}
          </p>
          <span class="text-link highlight-cta">Read</span>
        </RouterLink>
      </div>
    </section>

    <!-- Partnered-with section: holding off until there are more confirmed
         partners to show (CrossTech, crosstechpayments.com, /crosstech-logo.png;
         Nextera, nexteraglobal.io). -->

    <!-- The nav's ABOUT lands here, just above Services. The paragraph is
         the firm's description, moved up from Who we are. -->
    <section id="about" class="row row-stacked" aria-labelledby="about-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="about-title" class="row-title">About Ratha Global</h2>
          <p class="row-sublabel">Advisory and research</p>
        </header>
        <div class="row-body row-body-full">
          <p class="lede">
            Ratha Global is an advisory and research firm dedicated to mobilizing financing for
            emerging and developing economies. We combine original research, authoritative data,
            deep market experience and a worldwide network to design innovative financing solutions
            and build effective partnerships.
          </p>
        </div>
      </div>
    </section>

    <section id="services" class="row row-stacked" aria-labelledby="services-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="services-title" class="row-title">Services</h2>
          <p class="row-sublabel">Advisory &middot; Research &middot; Data</p>
        </header>
        <div class="row-body row-body-split row-body-split-wide">
          <div>
            <p class="lede">Strategic, advisory, analytic, growth and partnership services on:</p>
            <ul class="service-list">
              <li v-for="service in SERVICES" :key="service.name">
                <RouterLink
                  v-if="service.to"
                  :to="service.to"
                  class="service-link"
                  @mouseenter="prefetchRoute(service.to)"
                >
                  {{ service.name }}
                  <span class="service-arrow" aria-hidden="true">&rarr;</span>
                </RouterLink>
                <span v-else class="service-name">{{ service.name }}</span>
              </li>
            </ul>
          </div>
          <aside class="side-column" aria-labelledby="clients-title">
            <p id="clients-title" class="side-label">Clients</p>
            <ul class="side-list">
              <li v-for="client in CLIENTS" :key="client">{{ client }}</li>
            </ul>
          </aside>
        </div>
      </div>
    </section>

    <section class="row row-stacked band-1" aria-labelledby="help-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="help-title" class="row-title">How We Can Help</h2>
          <p class="row-sublabel">For governments, markets and the industry</p>
        </header>
        <div class="row-body row-body-full">
          <ul class="help-grid">
            <li v-for="item in HELP" :key="item.title">
              <h3 class="help-title">{{ item.title }}</h3>
              <p>{{ item.text }}</p>
            </li>
          </ul>
          <div class="data-feature">
            <div class="data-feature-text">
              <p class="eyebrow">Data and analytics</p>
              <h3 class="data-feature-title">
                Authoritative Data on Remittance Flows and Diaspora Savings
              </h3>
              <p>
                Time-series and bilateral data for 200 countries, Global Finance Factsheets for
                every country, and reports, projections and policy briefs tailored to clients&rsquo;
                needs.
              </p>
              <RouterLink
                to="/publications"
                class="text-link"
                @mouseenter="prefetchRoute('/publications')"
                >See the Report and Databases</RouterLink
              >
            </div>
            <figure class="data-feature-figure">
              <div class="data-feature-clip">
                <img
                  v-lightbox
                  src="/images/home/grr-figure-1-1.jpg"
                  width="832"
                  height="572"
                  alt="Figure 1.1 from the Global Remittances Report: remittances to low- and middle-income countries, at $949 billion in 2027, are larger than foreign direct investment and official development assistance combined"
                  loading="lazy"
                />
              </div>
              <figcaption>From the Global Remittances Report No. 1, December 2026</figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>

    <section id="who-we-are" class="row row-stacked" aria-labelledby="who-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="who-title" class="row-title">Who We Are</h2>
          <p class="row-sublabel">Founded by Dilip Ratha</p>
        </header>
        <div class="row-body row-body-split">
          <div class="who-text">
            <!-- Ratha Global is a global development finance advisory and research firm dedicated to mobilizing finance for emerging and developing economies. We combine original research, authoritative global data, deep market experience, and a worldwide network to develop innovative financing solutions and partnerships for governments, financial institutions, development agencies, investors, and fintech companies. -->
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
              securitization as a market-based approach to mobilizing capital when conventional
              market access is constrained, and was among the first to systematically estimate
              South-South flows of foreign direct investment, remittances, and migration.
              Recognizing the role credit ratings play in capital market access, he has also built
              models to predict sovereign ratings for countries that lack them or have outdated
              ones. He draws on his extensive research on bond spreads to guide issuers where, when,
              and how to issue, register and list bonds.
            </p>

            <p>
              Building on this foundation, Ratha Global advises clients on remittances, diaspora
              bonds, structured finance, and guarantees. The firm maintains authoritative datasets
              on remittance flows and diaspora savings, including time-series and bilateral
              remittance data covering some 200 countries, helping clients leverage predictable cash
              flows, strengthen credit profiles, mitigate risk, and connect development priorities
              with the requirements of international capital markets.
            </p>

            <p>
              Ratha Global draws on an extensive global network of policymakers, central banks,
              money transfer operators, investment bankers, investors, development practitioners,
              and fintech innovators to bridge development policy and private finance, turning
              knowledge and innovative ideas into actionable financing and development solutions and
              international partnerships.
            </p>
          </div>

          <aside class="who-sidebar">
            <figure class="who-portrait">
              <picture>
                <source srcset="/dilip_ratha_portrait.webp" type="image/webp" />
                <img
                  v-lightbox
                  src="/dilip_ratha_portrait_481.jpg"
                  alt="Dilip Ratha"
                  width="481"
                  height="640"
                  loading="lazy"
                  decoding="async"
                />
              </picture>
              <figcaption>Dilip Ratha, Founder &amp; CEO</figcaption>
            </figure>
            <a
              class="who-press"
              href="https://www.nytimes.com/2008/03/17/world/asia/17remit.html"
              target="_blank"
              rel="noopener"
            >
              <span class="who-press-header">
                <img class="who-press-logo" src="/nyt_logo.png" alt="The New York Times" />
                <span class="who-press-title">World Banker and His Cash Return Home</span>
              </span>
              <span class="who-press-desc">
                Jason DeParle's March 2008 profile of Ratha's work mainstreaming remittances in the
                global development agenda.
              </span>
            </a>
          </aside>
        </div>
      </div>
    </section>

    <section class="row row-stacked band-1" aria-labelledby="resources-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="resources-title" class="row-title">Resources</h2>
          <p class="row-sublabel">Talks, books and research</p>
        </header>
        <div class="row-body row-body-full">
          <div class="resource-grid">
            <a
              v-for="resource in RESOURCES"
              :key="resource.title"
              class="resource"
              :href="resource.href"
              target="_blank"
              rel="noopener"
            >
              <span class="resource-thumb">
                <img :src="resource.image" alt="" loading="lazy" />
              </span>
              <span class="resource-kind">{{ resource.kind }}</span>
              <span class="resource-title">{{ resource.title }}</span>
            </a>
          </div>
          <p class="resource-more">
            <a
              class="text-link"
              href="https://scholar.google.com/citations?user=9Y4tm18AAAAJ&hl=en"
              target="_blank"
              rel="noopener"
              >Research and Policy Resources</a
            >
            <RouterLink class="text-link" to="/notes" @mouseenter="prefetchRoute('/notes')"
              >Notes</RouterLink
            >
          </p>
        </div>
      </div>
    </section>

    <section id="contact" class="row row-stacked" aria-labelledby="contact-title">
      <div class="row-inner">
        <header class="row-head">
          <h2 id="contact-title" class="row-title">Contact</h2>
          <p class="row-sublabel">contact@rathaglobal.com</p>
        </header>
        <div class="row-body row-body-full">
          <ul class="contact-grid">
            <li>
              <h3 class="help-title">
                <RouterLink to="/publications">Subscribe to Data &amp; Reports</RouterLink>
              </h3>
              <p>
                Regular and customized data, reports, analysis, projections and strategic briefs
                from Ratha Global.
              </p>
            </li>
            <li>
              <h3 class="help-title">Book a Consultation</h3>
              <p>
                Reach out for advisory work on remittances, diaspora bonds, structured finance, and
                guarantees.
              </p>
            </li>
            <li>
              <h3 class="help-title">Media and Speaking Requests</h3>
              <p>Contact Dilip Ratha for keynote presentations or media interviews.</p>
            </li>
          </ul>
          <p class="contact-email">
            For all of the above, email
            <a class="text-link" href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>
          </p>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
/* The three highlights, on the first band under the banner: the report,
   the latest press release, a featured note. Opaque, so the vine passes
   behind it. */
.highlights-section {
  position: relative;
  z-index: 2;
  width: 100vw;
  max-width: 100vw;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  padding: 0;
  background: var(--band-1);
  border-bottom: 1px solid var(--rule);
}

.highlights-grid {
  display: grid;
  grid-template-columns: 1.25fr 1fr 1fr;
  max-width: 96rem;
  margin: 0 auto;
}

.highlight {
  display: flex;
  flex-direction: column;
  padding: 3rem max(2rem, 3.5vw) 3.25rem;
  transition: background 0.3s ease;
}

.highlight + .highlight {
  border-left: 1px solid var(--rule);
}

.highlight-post:hover,
.highlight-post:focus-visible {
  background: var(--band-2);
  color: inherit;
}

.highlight :deep(.eyebrow) {
  margin: 0 0 0.75rem;
}

.highlight-title {
  margin: 0;
  font-size: 1.35rem;
  line-height: 1.25;
  text-wrap: balance;
}

section .highlight-title::after {
  display: none;
}

.highlight-text {
  margin: 0.75rem 0 0;
  color: var(--color-text-soft);
  font-size: 0.98rem;
  line-height: 1.6;
}

.highlight-byline {
  margin: 0.6rem 0 0;
  color: var(--color-moss);
  font-size: 0.9rem;
  font-style: italic;
}

/* The lead highlight: three headline numbers, each on its own line under
   a rule, the figure large in serif. */
.highlight-lead-tag {
  color: var(--color-terracotta);
}

.highlight-lead-title {
  font-size: 1.6rem;
}

.lead-figures {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
  margin: 1.25rem 0 0;
  padding: 0;
  list-style: none;
}

/* Quiet figures: plain sans numbers at a modest size, a fine rule
   between them rather than over each, and small soft captions. */
.lead-figure {
  margin: 0;
  padding-left: 1rem;
  border-left: 1px solid var(--rule-soft);
}

.lead-figure:first-child {
  padding-left: 0;
  border-left: 0;
}

.lead-figure-value {
  display: block;
  color: var(--color-indigo);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: clamp(1.2rem, 1.55vw, 1.45rem);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
  white-space: nowrap;
}

.lead-figure-label {
  display: block;
  margin-top: 0.3rem;
  color: var(--color-moss);
  font-size: 0.76rem;
  line-height: 1.4;
}

@media (max-width: 640px) {
  .lead-figures {
    gap: 0.75rem;
  }

  .lead-figure {
    padding-left: 0.75rem;
  }
}

.highlight-cta {
  margin-top: auto;
  padding-top: 1.25rem;
}

.highlight-post:hover .highlight-cta::after,
.highlight-post:focus-visible .highlight-cta::after {
  transform: translateX(4px);
}

@media (max-width: 1024px) {
  .highlights-grid {
    grid-template-columns: 1fr 1fr;
  }

  .highlights-grid > :first-child {
    grid-column: 1 / -1;
    border-bottom: 1px solid var(--rule);
  }

  .highlights-grid > :nth-child(2) {
    border-left: none;
  }
}

@media (max-width: 640px) {
  .highlights-grid {
    grid-template-columns: 1fr;
  }

  .highlight {
    padding: 2rem 1.5rem;
  }

  .highlight + .highlight {
    border-left: none;
    border-top: 1px solid var(--rule);
  }

  .highlights-grid > :first-child {
    border-bottom: none;
  }
}

/* On the home page the rows' text keeps clear of the vine, which runs
   down the page halfway between the page edge and this text (App.vue). */
@media (min-width: 641px) {
  .row-inner {
    max-width: none;
    padding-left: calc(min(100vw, 90rem) * 0.1 + 3rem);
    padding-right: max(2rem, 6vw);
  }
}

/* The intro and list beside a narrower side column, as Publications'
   intro and Audience. */
.row-body-split {
  display: grid;
  /* The side column narrows with the window, so the two stay side by
     side down to tablet width. */
  grid-template-columns: minmax(0, 1fr) clamp(12rem, 24vw, 17rem);
  gap: 2rem clamp(2rem, 4vw, 4rem);
  max-width: none;
}

/* Services: a wider Clients column, so its longer entries wrap less. */
.row-body-split-wide {
  grid-template-columns: minmax(0, 1fr) clamp(14rem, 28vw, 24rem);
}

.row-body-full {
  max-width: none;
}

.row-body .lede {
  margin-top: 0;
}

@media (max-width: 760px) {
  .row-body-split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.service-list {
  margin: 1.5rem 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--rule);
}

.service-list li {
  margin: 0;
  border-bottom: 1px solid var(--rule);
}

.service-link,
.service-name {
  display: flex;
  align-items: baseline;
  /* The arrow sits just after its service name, not pushed to the far edge. */
  justify-content: flex-start;
  gap: 0.6rem;
  padding: 0.85rem 0;
  font-family: var(--font-serif);
  font-size: 1.15rem;
  color: var(--color-indigo);
  text-decoration: none;
}

.service-name {
  color: var(--color-text-soft);
}

.service-arrow {
  color: var(--color-terracotta);
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.service-link:hover,
.service-link:focus-visible {
  color: var(--color-terracotta);
}

.service-link:hover .service-arrow,
.service-link:focus-visible .service-arrow {
  transform: translateX(4px);
}

/* Clients: a quiet list beside the services, behind a thin rule. */
.side-column {
  padding-left: 2rem;
  border-left: 1px solid var(--rule);
}

.side-label {
  margin: 0 0 0.75rem;
  color: var(--color-moss);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.side-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.row-body .side-list li {
  margin: 0 0 0.6rem;
  color: var(--color-ink);
  font-size: 0.95rem;
  line-height: 1.45;
}

@media (max-width: 1100px) {
  .side-column {
    padding: 1.5rem 0 0;
    border-left: none;
    border-top: 1px solid var(--rule);
  }
}

/* How we can help, and Contact: short items in a grid, each under a
   rule. */
.help-grid,
.contact-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2.25rem 3rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.contact-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.help-grid li,
.contact-grid li {
  margin: 0;
  padding-top: 1.1rem;
  border-top: 1px solid var(--rule);
}

.help-title {
  margin: 0 0 0.5rem;
  font-size: 1.12rem;
  line-height: 1.3;
}

.help-title a {
  color: inherit;
  text-decoration: none;
}

.help-title a:hover,
.help-title a:focus-visible {
  color: var(--color-terracotta);
}

.help-grid p,
.contact-grid p {
  margin: 0;
}

@media (max-width: 900px) {
  .help-grid,
  .contact-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.75rem;
  }
}

/* Data and analytics: a short statement beside a figure clipped from
   the report, set like a page on Publications (on its own paper, a fine
   rule and a soft shadow), under a rule that closes the grid above. */
.data-feature {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  align-items: center;
  gap: 2.5rem 4rem;
  margin-top: 3.5rem;
  padding-top: 3rem;
  border-top: 1px solid var(--rule);
}

.data-feature-text .eyebrow {
  margin: 0 0 0.75rem;
}

.data-feature-title {
  margin: 0 0 0.9rem;
  font-size: 1.5rem;
  line-height: 1.25;
  text-wrap: balance;
}

.data-feature-text p:not(.eyebrow) {
  margin: 0 0 1.1rem;
}

.data-feature-figure {
  margin: 0;
}

.data-feature-clip {
  display: block;
  overflow: hidden;
  padding: 1.25rem 1.25rem 0.75rem;
  border: 1px solid var(--rule);
  /* The report page's own paper, so the crop has no visible edge. */
  background: #f7f4ec;
  box-shadow: 0 6px 18px rgba(23, 33, 31, 0.08);
  transition:
    box-shadow 0.3s ease,
    transform 0.3s ease;
}

.data-feature-clip:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 26px rgba(23, 33, 31, 0.12);
}

.data-feature-clip img {
  display: block;
  width: 100%;
  height: auto;
}

.data-feature-figure figcaption {
  margin-top: 0.7rem;
  color: var(--color-moss);
  font-size: 0.8rem;
}

@media (max-width: 900px) {
  .data-feature {
    grid-template-columns: minmax(0, 1fr);
  }
}

.who-text {
  max-width: 46rem;
}

.who-text p {
  margin: 0 0 1rem;
}

.who-sidebar {
  position: sticky;
  top: 2rem;
  align-self: start;
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.who-portrait {
  margin: 0;
}

.who-portrait img {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 5;
  object-fit: cover;
}

.who-portrait figcaption {
  margin-top: 0.6rem;
  color: var(--color-moss);
  font-size: 0.8rem;
}

.who-press {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--rule);
  text-decoration: none;
  line-height: 1.4;
}

.who-press-header {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.who-press-logo {
  flex-shrink: 0;
  width: auto;
  height: 28px;
  opacity: 0.82;
}

:global(html[data-theme-mode='dark'] .who-press-logo) {
  filter: invert(1);
}

.who-press-title {
  font-family: var(--font-serif);
  font-size: 1rem;
  color: var(--color-indigo);
  transition: color 0.2s ease;
}

.who-press-desc {
  color: var(--color-moss);
  font-size: 0.82rem;
}

.who-press:hover .who-press-title,
.who-press:focus-visible .who-press-title {
  color: var(--color-terracotta);
}

@media (max-width: 760px) {
  .who-sidebar {
    position: static;
    display: grid;
    grid-template-columns: minmax(0, 12rem) minmax(0, 1fr);
    align-items: start;
  }

  .who-press {
    padding-top: 0;
    border-top: none;
  }
}

/* Phones: a smaller portrait with the press piece still beside it, so the
   two fill the width rather than a lone fixed-width photo at the left. */
@media (max-width: 640px) {
  .who-sidebar {
    grid-template-columns: minmax(0, 9rem) minmax(0, 1fr);
    gap: 1.25rem;
  }

  .who-press-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .who-press-logo {
    height: 24px;
  }
}

/* Resources: three pictures, each a tile with its kind and title over a
   dark wash at the foot. On hover the tile lifts, the wash deepens, the
   picture zooms a little and the title warms to saffron. */
.resource-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.5rem;
}

.resource {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 0.3rem;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  padding: 1.25rem 1.4rem;
  color: var(--color-on-photo);
  text-decoration: none;
  transition:
    transform 0.4s cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 0.4s ease;
}

.resource-thumb {
  position: absolute;
  inset: 0;
  z-index: 0;
}

.resource-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}

/* Two washes stacked: the resting one, and a deeper one that fades in on
   hover (opacity animates smoothly where a gradient can't). */
.resource::before,
.resource::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}

.resource::before {
  background: linear-gradient(
    180deg,
    rgba(17, 23, 22, 0) 30%,
    rgba(17, 23, 22, 0.55) 65%,
    rgba(17, 23, 22, 0.82) 100%
  );
}

.resource::after {
  background: linear-gradient(
    180deg,
    rgba(23, 41, 52, 0.25) 0%,
    rgba(17, 23, 22, 0.65) 55%,
    rgba(17, 23, 22, 0.9) 100%
  );
  opacity: 0;
  transition: opacity 0.4s ease;
}

.resource-kind,
.resource-title {
  position: relative;
  z-index: 2;
  transition:
    transform 0.4s cubic-bezier(0.22, 1, 0.36, 1),
    color 0.3s ease;
}

.resource-kind {
  color: color-mix(in srgb, #f3efe6 78%, transparent);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.resource-title {
  color: #f3efe6;
  font-family: var(--font-serif);
  font-size: 1.15rem;
  line-height: 1.3;
}

.resource:focus-visible {
  transform: translateY(-4px);
  box-shadow: 0 12px 28px rgba(23, 33, 31, 0.18);
}

.resource:focus-visible::after {
  opacity: 1;
}

.resource:focus-visible .resource-thumb img {
  transform: scale(1.06);
}

.resource:focus-visible .resource-title {
  transform: translateY(-2px);
  color: color-mix(in srgb, var(--color-saffron) 55%, white);
}

@media (hover: hover) {
  .resource:hover {
    transform: translateY(-4px);
    box-shadow: 0 12px 28px rgba(23, 33, 31, 0.18);
  }

  .resource:hover::after {
    opacity: 1;
  }

  .resource:hover .resource-thumb img {
    transform: scale(1.06);
  }

  .resource:hover .resource-kind,
  .resource:hover .resource-title {
    transform: translateY(-2px);
  }

  .resource:hover .resource-title {
    color: color-mix(in srgb, var(--color-saffron) 55%, white);
  }
}

@media (max-width: 900px) {
  .resource-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
  }

  .resource {
    aspect-ratio: 16 / 7;
  }
}

.resource-more {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 2.5rem;
  margin: 2.5rem 0 0;
}

@media (max-width: 900px) {
  .resource-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.75rem;
  }

  .resource-thumb {
    aspect-ratio: 16 / 7;
  }
}

.contact-email {
  margin: 2.5rem 0 0;
}

#contact,
#services {
  scroll-margin-top: 2rem;
}

/* The banner: the flags photo edge to edge (drifting slowly as the page
   scrolls), the headline and actions over it on the rows' left edge, and
   the report's cover, upright, at the right like a page on Publications. A deep
   wash runs in from the left behind the text, so it reads clearly over
   any part of the photo, and fades out before the cover. The colours here
   are fixed, not the theme's: they sit on a photo. Opaque, so the vine
   starts below it. */
.hero {
  position: relative;
  z-index: 2;
  display: grid;
  /* The pane as wide as its text needs; the photo takes the rest. */
  grid-template-columns: minmax(0, auto) minmax(16rem, 1fr);
  overflow: hidden;
  width: 100vw;
  max-width: 100vw;
  min-height: clamp(28rem, 64vh, 38rem);
  margin-top: -1rem;
  margin-left: calc(50% - 50vw);
  margin-right: calc(50% - 50vw);
  padding: 0;
  background: var(--hero-wash);
}

.hero-photo {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
}

.hero-bg {
  position: absolute;
  top: -38%;
  bottom: -38%;
  left: 0;
  right: 0;
  /* 1600px wide is plenty behind the frosted pane; WebP (81 KB) where
     the browser takes it, else a 1600px JPG. The 3199px original stays in
     public/ for anyone who needs it. */
  background-image: url('/flags_on_sky_1600.jpg');
  background-image: image-set(
    url('/flags_on_sky.webp') type('image/webp'),
    url('/flags_on_sky_1600.jpg') type('image/jpeg')
  );
  background-position: center;
  background-size: cover;
  background-repeat: no-repeat;
  /* The photo as it is, unfiltered; only a faint even wash goes over it
     (.hero-scrim). The frosted pane gives the text its contrast. */
  will-change: transform;
}

/* The hero's colours all come from the theme: a dark grey tinted with
   the theme's primary (on the default palette a slate with a trace of
   blue), seen behind the photo until it loads and faintly over it after;
   the text sits on a card (below). */
.hero {
  --hero-wash: color-mix(in srgb, var(--color-indigo) 30%, #2c2f31);
}

/* A faint, even wash of that grey over the whole photo: a little darker,
   with a trace of the theme's colour, but no gradient and no colour
   change in the photo itself. */
.hero-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: color-mix(in srgb, var(--hero-wash) 30%, transparent);
}

/* Fine monochrome noise, for the matte finish. */
.hero {
  --hero-grain: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}

/* A fine grain over the whole photo, so it and the wash read as one
   near-matte surface rather than a glossy print. */
.hero-grain {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: var(--hero-grain);
  background-size: 180px;
  mix-blend-mode: overlay;
  opacity: 0.4;
}

/* Dark themes' primary is a light colour: draw the grey from their page
   instead. */
:global(html[data-theme-mode='dark'] .hero) {
  --hero-wash: color-mix(in srgb, var(--color-paper) 60%, #3a4044);
}

.hero-text,
.hero-visual {
  position: relative;
  z-index: 2;
}

.hero-text {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  /* A caption plate standing on the foot of the photo, its left edge on
     the masthead's (App.vue's --masthead-inset, so it lines up with the
     logo), and only as tall as its text, so the photo stays open above it
     and to the right. */
  align-self: end;
  margin: 0 0 0 max(2rem, 3.5vw);
  padding: 3rem 3.25rem 3.25rem clamp(2rem, 3vw, 3rem);
}

/* Frosted glass behind the text: the photo blurred and softened through
   a translucent card of the site's own page colour (or indigo, below).
   Square, like the rest of the site, with a terracotta rule along the
   top that echoes the news banner's, a fine light edge at the sides, a
   tight contact shadow and a wide soft drop shadow, and the same grain
   as the photo, so the glass is near-matte. Without backdrop-filter, a
   denser card instead. The text takes its colours from --hero-pane-*,
   set for the card's colour. */
.hero {
  --hero-pane-text: var(--color-ink);
  --hero-pane-soft: var(--color-text-soft);
  --hero-pane-kicker: var(--color-terracotta);
}

.hero-text {
  border: 1px solid color-mix(in srgb, var(--color-paper) 70%, #fff);
  border-top: 3px solid var(--color-terracotta);
  border-bottom: 0;
  border-radius: 0;
  background: color-mix(in srgb, var(--color-paper) 94%, transparent);
  box-shadow:
    0 2px 6px rgba(0, 0, 0, 0.16),
    0 22px 70px 4px rgba(0, 0, 0, 0.3);
}

/* The pane's grain: under its text, blended into its own fill. */
.hero-text::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: var(--hero-grain);
  background-size: 180px;
  mix-blend-mode: overlay;
  opacity: 0.22;
  pointer-events: none;
}

@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .hero-text {
    /* Enough of the page colour that the text reads like it does on the
       page, with the photo still showing softly through. */
    background: color-mix(in srgb, var(--color-paper) 78%, transparent);
    -webkit-backdrop-filter: blur(14px) saturate(0.8);
    backdrop-filter: blur(14px) saturate(0.8);
  }
}

/* The indigo card (HERO_CARD): the theme's primary taken a shade deeper
   toward black, a little of the photo still showing through, with the
   page colour for its text and a lightened terracotta for the kicker, so
   both read on the dark glass. */
.hero-card-indigo {
  --hero-card-indigo: color-mix(in srgb, var(--color-indigo) 72%, #000);
  --hero-card-solid: var(--hero-card-indigo);
  --hero-pane-text: var(--color-paper);
  --hero-pane-soft: color-mix(in srgb, var(--color-paper) 78%, var(--color-indigo));
  --hero-pane-kicker: color-mix(in srgb, var(--color-terracotta) 62%, #fff);
}

.hero-card-indigo .hero-text {
  border-color: color-mix(in srgb, var(--color-indigo) 75%, #fff);
  border-top-color: var(--color-terracotta);
  background: color-mix(in srgb, var(--hero-card-indigo) 97%, transparent);
}

/* Less grain on the dark glass, where it would grey the colour. */
.hero-card-indigo .hero-text::before {
  opacity: 0.1;
}

@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .hero-card-indigo .hero-text {
    background: color-mix(in srgb, var(--hero-card-indigo) 92%, transparent);
  }
}

/* Dark themes: their primary is light, so the card keeps the page
   colour, whichever HERO_CARD is set to; and see the card's dark-theme
   look below. */
:global(html[data-theme-mode='dark'] .hero-card-indigo) {
  --hero-card-solid: var(--color-paper);
  --hero-pane-text: var(--color-ink);
  --hero-pane-soft: var(--color-text-soft);
  --hero-pane-kicker: var(--color-terracotta);
}

/* Dark themes, either card: a nearly solid plate of the dark page
   colour, so a bright sky can't show through and turn it a muddy grey,
   edged in the theme's own rule colour rather than a light line; and the
   photo dimmed toward the page colour, so it doesn't glare against a
   dark page. */
:global(html[data-theme-mode='dark'] .hero .hero-text) {
  border-color: var(--rule);
  border-top-color: var(--color-terracotta);
  background: color-mix(in srgb, var(--color-paper) 94%, transparent);
}

:global(html[data-theme-mode='dark'] .hero .hero-scrim) {
  background: color-mix(in srgb, var(--color-paper) 42%, transparent);
}

/* Balanced wrapping shortens the lines but not the heading's box, so the
   box is capped near the longest balanced line (in em, so it holds at
   every size): the pane then ends just past the text. */
.hero-pane {
  max-width: 40rem;
}

.hero .hero-kicker {
  margin: 0 0 1rem;
  color: var(--hero-pane-kicker);
}

.hero h1 {
  max-width: 14.6em;
  margin: 0;
  color: var(--hero-pane-text);
  font-size: clamp(2.05rem, 3vw, 2.9rem);
  line-height: 1.1;
  text-wrap: balance;
}

.hero-sub {
  max-width: 32rem;
  margin: 1.4rem 0 0;
  color: var(--hero-pane-soft);
  font-size: clamp(1.1rem, 1.35vw, 1.3rem);
  line-height: 1.5;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1rem;
  margin-top: 2.25rem;
}

/* The description above the buy button, on hover or keyboard focus. The
   tooltip's own bottom padding bridges the gap to the button, so moving
   the pointer onto it doesn't close it. */
.hero-buy-wrap {
  position: relative;
  display: inline-block;
}

.hero-tip {
  position: absolute;
  bottom: 100%;
  left: 0;
  z-index: 3;
  width: min(25rem, calc(100vw - 4rem));
  padding-bottom: 0.7rem;
  opacity: 0;
  visibility: hidden;
  transform: translateY(4px);
  transition:
    opacity 0.18s ease,
    transform 0.18s ease,
    visibility 0s linear 0.18s;
}

.hero-buy-wrap:hover .hero-tip,
.hero-buy-wrap:focus-within .hero-tip {
  opacity: 1;
  visibility: visible;
  transform: none;
  transition-delay: 0s;
}

/* In the site's own style, like the card it rises from: square, the
   page colour, a terracotta rule along the top, and a small uppercase
   label over the text. Always the page colour, whichever colour the card
   is, so it reads as a note laid over it. */
.hero-tip-box {
  display: block;
  padding: 1rem 1.2rem 1.1rem;
  border: 1px solid var(--rule);
  border-top: 3px solid var(--color-terracotta);
  border-radius: 0;
  background: var(--color-paper);
  color: var(--color-text-soft);
  font-size: 0.9rem;
  line-height: 1.55;
  text-align: left;
  box-shadow:
    0 2px 6px rgba(0, 0, 0, 0.12),
    0 14px 36px rgba(14, 20, 24, 0.28);
}

.hero-tip-title {
  display: block;
  margin-bottom: 0.45rem;
  color: var(--color-terracotta);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.72rem;
  line-height: 1.4;
}

.hero-tip-text {
  display: block;
}

@media (prefers-reduced-motion: reduce) {
  .hero-tip {
    transition: none;
    transform: none;
  }
}

/* The hero's two actions, centred under the text: the same height and
   type, so they read as a pair, and square like every button on the
   site. Get the Report is solid in the accent with an arrow that nudges
   forward on hover; Watch the Launch Event is an outline in the pane's
   text colour. */
.hero-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  min-height: 3rem;
  padding: 0 1.4rem;
  border: 1px solid transparent;
  border-radius: 0;
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: 0.01em;
  line-height: 1;
  text-decoration: none;
  white-space: nowrap;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.hero-btn-primary {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  box-shadow: 0 1px 2px rgba(14, 20, 24, 0.18);
}

.hero-btn-primary:hover,
.hero-btn-primary:focus-visible {
  border-color: var(--color-terracotta-deep);
  background: var(--color-terracotta-deep);
  color: var(--color-on-accent);
}

.hero-btn-outline {
  border-color: color-mix(in srgb, var(--hero-pane-text) 45%, transparent);
  background: transparent;
  color: var(--hero-pane-text);
}

.hero-btn-outline:hover,
.hero-btn-outline:focus-visible {
  border-color: var(--hero-pane-text);
  background: color-mix(in srgb, var(--hero-pane-text) 8%, transparent);
  color: var(--hero-pane-text);
}

.hero-btn-play {
  width: 0.7rem;
  height: 0.7rem;
}

.hero-btn-arrow {
  display: inline-block;
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.hero-btn:hover .hero-btn-arrow,
.hero-btn:focus-visible .hero-btn-arrow {
  transform: translateX(3px);
}

/* The row in the middle of the pane, and the hover card centred over
   Get the Report rather than hanging off its left edge. */
.hero-actions {
  justify-content: center;
}

.hero-tip {
  left: 50%;
  translate: -50% 0;
}

/* The pair stays on one row at every width, never stacked. */
.hero-actions {
  flex-wrap: nowrap;
}

.hero-label-short {
  display: none;
}

/* The buy button's full label, only where both buttons fit the card's
   own width with it: the pair then needs 532px, which the row reaches at
   about 1215px. Any narrower and it would stretch the card. */
.hero-buy-full {
  display: none;
}

@media (min-width: 1240px) {
  .hero-buy-full {
    display: inline;
  }

  .hero-buy-short {
    display: none;
  }
}

/* Phones: a little shorter and smaller, at the text's scale. */
@media (max-width: 640px) {
  .hero-actions {
    gap: 0.6rem;
    margin-top: 1.75rem;
  }

  .hero-btn {
    min-height: 2.6rem;
    padding: 0 0.95rem;
    font-size: 0.9rem;
  }
}

/* The narrowest screens: the two split the row into equal halves, Get
   the Report drops its arrow and the second takes its short label, so
   both fit down to 320px. */
@media (max-width: 480px) {
  .hero-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .hero-buy-wrap,
  .hero-btn {
    width: 100%;
    min-width: 0;
  }

  .hero-buy .hero-btn-arrow {
    display: none;
  }

  .hero-btn {
    padding: 0 0.6rem;
    font-size: 0.875rem;
  }

  .hero-label-full {
    display: none;
  }

  .hero-label-short {
    display: inline;
  }
}

.hero-visual {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 3rem 2rem;
}

.hero-cover {
  display: block;
  width: clamp(12rem, 18vw, 17rem);
  box-shadow:
    0 1px 3px rgba(14, 20, 24, 0.16),
    0 16px 36px rgba(14, 20, 24, 0.3);
  transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);
}

.hero-cover img {
  display: block;
  width: 100%;
  height: auto;
}

.hero-cover:hover {
  transform: translateY(-4px);
}

@media (max-width: 1024px) {
  .hero {
    grid-template-columns: minmax(0, auto) minmax(12rem, 1fr);
  }

  .hero-text {
    padding-right: 2rem;
  }
}

/* Phones and small tablets: the text alone over the photo, the wash
   covering all of it; the cover is left to the highlights below. */
@media (max-width: 760px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }

  /* Phones: stacked like an article's lead, the photo as a band across
     the top and the card a solid full-width block directly under it,
     rather than a card covering most of a narrow photo. */
  .hero {
    --hero-band: clamp(12rem, 56vw, 18rem);
  }

  .hero-photo,
  .hero-scrim,
  .hero-grain {
    bottom: auto;
    height: var(--hero-band);
  }

  .hero-bg {
    top: -7%;
    bottom: -7%;
  }

  .hero .hero-text {
    align-self: start;
    margin: var(--hero-band) 0 0;
    padding: 1.75rem 1.5rem 2.25rem;
    border-left: 0;
    border-right: 0;
    border-bottom: 0;
    /* Solid: there's no photo behind it here to frost. */
    background: var(--hero-card-solid, var(--color-paper));
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    box-shadow: none;
  }

  .hero h1 {
    font-size: 1.65rem;
  }

  .hero-visual {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hero-cover {
    transition: none;
  }
}
</style>
