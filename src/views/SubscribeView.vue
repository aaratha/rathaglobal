<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { OPEN_ACCESS_REPORT_PDF } from '../lib/openAccess'
import { TIERS, type Tier } from '../lib/tiers'

// A short tier comparison only: what each tier includes. Users and
// editions come from lib/tiers.ts, shared with PublicationsView, which is
// the one place that lists the items one by one, shows the live price of
// anything sold online and lets a visitor buy or request them - this page
// links there instead of repeating it.
const featureRows = ['Report', 'Country time series', 'Bilateral matrix']

// One entry per row in featureRows, aligned by index. '—' means not included.
const FEATURES: Record<Tier, string[]> = {
  open: ['Global Remittances Report', '—', '—'],
  professional: ['Global Remittances Report Pro', 'Country time series Pro (2000–2026)', '—'],
  enterprise: [
    'Global Remittances Report Pro',
    'Country time series Enterprise (2000–2026, 2027 forecast)',
    'About 9,400 corridors',
  ],
}

const columns = TIERS.map((t) => ({
  name: t.label,
  // The * points at the citation footnote under the table.
  audience: t.tier === 'open' ? `${t.sublabel}*` : t.sublabel,
  features: FEATURES[t.tier],
}))

// The FAB's job is to jump the reader to pricing - down in the normal case,
// but up if the reader has scrolled past #pricing-title and back out the
// bottom of the page, so the arrow always points the direction the jump
// actually goes. Once that section is actually on screen, a fixed
// bottom-right button has nothing left to do and, on narrow viewports where
// content runs edge to edge, sits on top of the section's own trailing text
// (e.g. the disclaimer) instead - so it hides itself once #pricing-title is
// in view.
const pricingTitleEl = ref<HTMLElement | null>(null)
const showPricingFab = ref(true)
const pricingIsAbove = ref(false)
let pricingTitleObserver: IntersectionObserver | null = null

onMounted(() => {
  if (!pricingTitleEl.value) return
  pricingTitleObserver = new IntersectionObserver(
    ([entry]) => {
      showPricingFab.value = !entry!.isIntersecting
      pricingIsAbove.value = entry!.boundingClientRect.top < 0
    },
    { threshold: 0 },
  )
  pricingTitleObserver.observe(pricingTitleEl.value)
})

onUnmounted(() => {
  pricingTitleObserver?.disconnect()
})
</script>

<template>
  <main class="page-content">
    <section class="subscribe-intro" aria-labelledby="subscribe-title">
      <div class="content-container">
        <p class="eyebrow">
          First edition
          <span class="eyebrow-divider">&middot;</span>
          December 2026
        </p>
        <h1 id="subscribe-title">Global Remittances Report &amp; Database</h1>
        <p>
          The Global Remittances Report (GRR) provides, twice a year in June and December, an
          independent and authoritative account of remittance flows worldwide. Each edition updates
          the latest estimates for 218 economies, reviews the developments that have shaped flows
          since the previous edition, and presents an estimate for the current year and a forecast
          for the next. The first edition, in December 2026, covers flows through 2025, estimates
          for 2026 and a forecast for 2027.
        </p>
        <p>
          Remittances to low- and middle-income countries are now larger than foreign direct
          investment and official development assistance combined, and for many countries they are
          the largest source of foreign exchange. The forces acting on them are shifting quickly:
          new taxes on remittances, tighter migration policies and deportations, cuts in official
          aid, trade tensions, conflicts, and the rapid spread of digital channels, including
          stablecoins. Policymakers and markets need a current, independent reading of what these
          developments mean for remittance flows. The GRR provides it, tracking outward as well as
          inward flows, in high-income as well as low- and middle-income countries.
        </p>
      </div>
    </section>

    <section class="tiers-section" aria-labelledby="pricing-title">
      <div class="content-container">
        <h2 id="pricing-title" ref="pricingTitleEl">Pricing and access</h2>
        <p>
          Access to the December 2026 and June 2027 editions of the report, the country time series
          for 218 economies, and the bilateral remittance matrix of about 9,400 corridors.
        </p>

        <div class="feature-chart-wrap">
          <table class="feature-chart">
            <thead>
              <tr>
                <th scope="col" />
                <th v-for="column in columns" :key="column.name" scope="col">
                  <span class="tier-name">{{ column.name }}</span>
                  <span class="tier-audience">{{ column.audience }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in featureRows" :key="row">
                <th scope="row">{{ row }}</th>
                <td v-for="column in columns" :key="column.name">
                  {{ column.features[i] }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="tier-custom-work">
          <p>
            <strong>Custom work, priced on request:</strong> specific country time series and
            remittance corridors, expert consultations, advance access up to 72 hours before public
            release, country and corridor studies, Global Finance Factsheets, projections and policy
            briefs.
          </p>
        </div>

        <div id="download" class="subscribe-cta">
          <div class="subscribe-cta-actions">
            <a
              :href="OPEN_ACCESS_REPORT_PDF"
              target="_blank"
              rel="noopener"
              class="button download-cta-button"
            >
              Download the Open Access report
            </a>
            <span class="subscribe-cta-or">or</span>
            <RouterLink to="/publications" class="button signup-cta-button">
              See items and prices
            </RouterLink>
          </div>
          <p class="signup-cta-note">
            Publications lists every item in each tier, with prices for anything sold online, and is
            where you buy or request them. The Open Access report is free to download, no account
            needed. Reach out for inquiries on custom work.
          </p>
        </div>

        <div class="tier-notes">
          <div class="tier-footnotes">
            <p>* Open Access: citation required when quoting from the report or data.</p>
            <p>
              <a href="https://nexteraglobal.io/" target="_blank" rel="noopener"
                >Nextera Global Association</a
              >
              members receive a discount.
            </p>
          </div>
        </div>
      </div>
    </section>

    <section aria-labelledby="outline-title">
      <div class="content-container">
        <h2 id="outline-title">The Report</h2>
        <p>
          Each edition runs to about 35 pages in two parts, plus data annexes. Part 1 covers
          <strong>global and regional trends and outlook</strong>: estimates of inward and outward
          flows for the current year and forecasts for the next year; the drivers behind them, from
          jobs and wages in host economies to oil prices, exchange rates, conflicts and sanctions,
          and immigration policy; regional trends; <strong>corridors</strong>, drawing on the
          bilateral remittance matrix; and the <strong>cost of sending money</strong>. Part 2 is
          this edition's special focus, <strong>diaspora finance</strong>: how diaspora savings can
          support economic stability in emerging and developing economies, including a look at
          India's 2026 FCNR(B) deposit swap.
        </p>
      </div>
    </section>

    <section aria-labelledby="database-title">
      <div class="content-container">
        <h2 id="database-title">The Global Remittances Database</h2>
        <p>
          The Global Remittances Database (GRD) provides the numbers behind the Global Remittances
          Report in ready-to-use files, on consistent definitions across years and editions.
          Remittances are measured as personal transfers plus compensation of employees, following
          the IMF's Balance of Payments Manual (BPM6).
        </p>
        <p>
          <strong>Country data.</strong> Annual remittance inflows for 218 economies from 2000 to
          2025, with remittances as a share of GDP for 2025, Ratha Global estimates for the current
          year and a forecast for the next. Only 150 economies report 2025 inflows, and 154 report
          outflows. Ratha Global fills the gaps for the 68 economies without official data, with
          documented estimates, including for Afghanistan, Cuba, Myanmar, Syria, Viet Nam and Yemen.
          Every value is flagged by source, so official figures and estimates are always
          distinguishable. The series are refreshed with every edition, months before official
          balance-of-payments data for the latest year are released.
        </p>
        <p>
          <strong>Bilateral data.</strong> A bilateral migration matrix of 313 million migrants in
          about 11,500 origin&ndash;destination corridors, built from the latest censuses,
          population registers and work-permit statistics. From it, a bilateral remittance matrix
          estimates flows in about 9,400 corridors among the 218 economies, using a method developed
          by Dilip Ratha in 2007. Both matrices are updated about twice a year, whenever a new
          edition of the Global Remittances Report is published.
        </p>
      </div>
    </section>

    <section aria-labelledby="audience-title">
      <div class="content-container">
        <h2 id="audience-title">Audience</h2>
        <p>
          The report and database are designed for readers who need reliable numbers on remittances
          for decisions, analysis and policy:
          <strong>remittance companies and fintechs</strong> sizing markets and choosing corridors;
          <strong>governments, central banks and debt managers</strong> monitoring the balance of
          payments; <strong>investors, banks and rating agencies</strong> assessing sovereign risk;
          <strong>international organizations</strong> working on surveillance and development
          finance; and <strong>researchers, foundations and diaspora organizations</strong>.
        </p>
        <p>
          The first edition was released in December 2026 with the country time series and the
          bilateral matrices. Subsequent editions will appear every June and December, each with a
          launch webinar and publication on rathaglobal.com.
        </p>
        <p>
          Access ranges from a free open-access tier to enterprise licenses &mdash; see pricing
          below, or contact
          <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a> for details.
        </p>
      </div>
    </section>

    <section class="author-section" aria-labelledby="author-title">
      <div class="content-container">
        <h2 id="author-title">About the lead author</h2>
        <div class="author-layout">
          <img
            class="author-portrait"
            src="/dilip_ratha_portrait_web.jpg"
            alt="Dilip Ratha, Founder and CEO of Ratha Global"
          />
          <div class="author-text">
            <p>
              Dilip Ratha, Founder and CEO of Ratha Global, brings three decades of experience
              spanning the World Bank, MIGA, investment banking and academia. He compiled the first
              global tally of remittance flows, proposed the definition of remittances that led to
              the revision of the IMF's Balance of Payments Manual, and developed the bilateral
              remittance matrix in 2007, publishing every edition through 2021. He led 40 editions
              of the World Bank's Migration and Development Brief and founded KNOMAD and the African
              Institute for Remittances. Data from the series he produced have been used by the IMF
              and the World Bank in debt sustainability analysis and by Moody's, Fitch and S&amp;P
              in sovereign credit ratings.
            </p>
          </div>
        </div>
      </div>
    </section>

    <section aria-label="Contact and disclaimer">
      <div class="content-container">
        <div class="tier-notes">
          <p class="tier-contact">
            Subscribe or ask a question:
            <a href="mailto:contact@rathaglobal.com?subject=Global%20Remittances%20Report"
              >contact@rathaglobal.com</a
            >
          </p>

          <p class="tier-disclaimer">
            Ratha Global is an independent firm with no affiliation with any government,
            international organization or remittance company. It supports public and private sector
            clients in the areas of remittances, diaspora finance, credit enhancement, and
            innovative capital solutions.
          </p>
        </div>
      </div>
    </section>

    <a
      v-if="showPricingFab"
      href="#pricing-title"
      class="pricing-fab"
      aria-label="Jump to pricing and access"
    >
      Pricing <span aria-hidden="true">{{ pricingIsAbove ? '↑' : '↓' }}</span>
    </a>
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

/* Matches BlogPost's .post-container: a single centered reading column,
   rather than text filling this page's full (left-gutter-padded) section
   width. */
.content-container {
  max-width: 52rem;
  margin: 0 auto;
}

/* Mirrors the global `section h2` underline treatment (App.vue) - the h1
   itself isn't matched by that selector, so it's repeated here and the h1
   is added to App.vue's updateHeadingHighlights() query by id so it can
   still pick up .heading-centered on scroll. */
#subscribe-title {
  position: relative;
  display: inline-block;
  padding-bottom: 0.6rem;
  margin-bottom: 1.5rem;
  font-size: 2.6rem;
  line-height: 1.2;
  letter-spacing: 0.02em;
}

#subscribe-title::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: 0;
  width: 3rem;
  height: 3px;
  border-radius: 2px;
  background: var(--color-terracotta);
  transition: width 0.6s ease;
}

#subscribe-title.heading-centered::after {
  width: 100%;
}

@media (prefers-reduced-motion: reduce) {
  #subscribe-title::after {
    width: 100%;
    transition: none;
  }
}

.subscribe-intro {
  padding-bottom: 1rem;
}

.author-layout {
  display: flex;
  align-items: flex-start;
  gap: 2rem;
}

.author-portrait {
  flex: 0 0 auto;
  width: 140px;
  height: 140px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid rgba(168, 137, 88, 0.35);
}

.author-text {
  flex: 1 1 auto;
  min-width: 0;
}

@media (max-width: 640px) {
  .author-layout {
    flex-direction: column;
    align-items: flex-start;
    gap: 1.25rem;
  }
}

.tiers-section {
  padding-top: 2.75rem;
}

/* Scroll-shadow trick: two "cover" gradients (attachment: local, so they
   scroll along with the table itself) sit exactly over two "shadow"
   gradients (attachment: scroll, so they stay pinned to the wrap's own
   edges). At rest, scrolled to the start, the left cover exactly hides the
   left shadow - nothing to indicate, since there's nothing to scroll back
   to. Scroll right and the cover moves away with the content while the
   shadow stays docked at the edge, revealing it - a cue that there's more
   off to that side. Same in reverse for the right edge. No JS needed; it
   falls out of how the two attachment modes interact. */
.feature-chart-wrap {
  overflow-x: auto;
  margin-top: 1.5rem;
  background-image:
    linear-gradient(to right, var(--color-paper), rgba(243, 239, 230, 0)),
    linear-gradient(to left, var(--color-paper), rgba(243, 239, 230, 0)),
    radial-gradient(farthest-side at 0% 50%, rgba(23, 33, 31, 0.2), rgba(23, 33, 31, 0)),
    radial-gradient(farthest-side at 100% 50%, rgba(23, 33, 31, 0.2), rgba(23, 33, 31, 0));
  background-repeat: no-repeat;
  background-size:
    2.5rem 100%,
    2.5rem 100%,
    1rem 100%,
    1rem 100%;
  background-position:
    left top,
    right top,
    left top,
    right top;
  background-attachment: local, local, scroll, scroll;
}

.feature-chart {
  width: 100%;
  min-width: 52rem;
  border-collapse: collapse;
  /* Fixed layout: the label column keeps its explicit 11rem, and the three
     tier columns (left unset) split the remaining width evenly - auto
     layout only ever used width as a hint, which is why Open Access kept
     drifting narrower or needed a hand-tuned width. */
  table-layout: fixed;
  background: rgba(36, 59, 83, 0.05);
}

.feature-chart th,
.feature-chart td {
  padding: 1rem 1.25rem;
  text-align: left;
  vertical-align: top;
  font-weight: 400;
}

.feature-chart thead th {
  padding-bottom: 1.25rem;
  border-bottom: 2px solid var(--color-brass);
}

.feature-chart tbody tr {
  border-top: 1px solid rgba(168, 137, 88, 0.35);
}

.feature-chart tbody th {
  font-weight: 700;
  color: var(--color-indigo);
}

/* The row-label column (feature names, top-left corner) isn't a tier - keep
   it narrow and let the three tier columns share the rest evenly. */
.feature-chart th:first-child,
.feature-chart td:first-child {
  width: 11rem;
}

.feature-chart .tier-name {
  display: block;
  font-family: var(--font-serif);
  font-size: 1.3rem;
  color: var(--color-indigo);
}

.feature-chart .tier-audience {
  display: block;
  margin-top: 0.3rem;
  font-size: 0.85rem;
  color: var(--color-ink);
}

/* Enterprise (the last column) is the premium tier - give it the same
   terracotta accent the old card design used to flag the top tier. */
.feature-chart tr > :last-child {
  background: rgba(184, 92, 69, 0.07);
}

.feature-chart thead tr > :last-child {
  border-bottom-color: var(--color-terracotta);
}

.subscribe-cta {
  /* #download is linked to from the press release - leave room above the
     buttons so they don't land flush against the top of the window. */
  scroll-margin-top: 6rem;
  margin-top: 1.75rem;
  padding-top: 1.75rem;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
  text-align: center;
}

.subscribe-cta-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.75rem 1rem;
}

.subscribe-cta-or {
  color: var(--color-moss);
  font-style: italic;
}

/* Too narrow for both buttons on one line - stack them with "or" between,
   rather than letting the "or" wrap onto the end of the first row. */
@media (max-width: 640px) {
  .subscribe-cta-actions {
    flex-direction: column;
    gap: 0.5rem;
  }
}

/* The download is the primary action (solid terracotta); sign-up beside
   it is secondary - same terracotta, but outlined on paper. */
.download-cta-button {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
}

.download-cta-button:hover,
.download-cta-button:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
}

.signup-cta-button {
  border-color: var(--color-terracotta);
  color: var(--color-terracotta);
  font-weight: 700;
}

.signup-cta-button:hover,
.signup-cta-button:focus-visible {
  color: #a24e38;
  border-color: #a24e38;
}

.signup-cta-note {
  max-width: 34rem;
  margin: 0.85rem auto 0;
  color: var(--color-moss);
  font-size: 0.85rem;
  line-height: 1.5;
}

.tier-notes {
  margin-top: 2.5rem;
  padding-top: 1.75rem;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
}

/* Actual footnotes (the * marker, plus the discount note) stay small
   and quiet - they're asides, not content to read on their own. */
.tier-footnotes p {
  margin: 0 0 0.4rem;
  color: var(--color-moss);
  font-size: 0.85rem;
  line-height: 1.5;
}

.tier-footnotes p:last-child {
  margin-bottom: 0;
}

/* "Custom work" is a real offering, not a footnote - a tinted panel (same
   treatment as .help-featured on the homepage) gives it the weight of
   actual content instead of burying it in the small print. */
/* Sits flush against the table above (same background tint, no gap) with
   a divider instead of a margin, so it reads as one continuous card
   rather than two separate boxes stacked with a gap between them. */
.tier-custom-work {
  margin-top: 0;
  padding: 1.1rem 1.25rem;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
  background: rgba(36, 59, 83, 0.05);
}

.tier-custom-work p {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.6;
}

.tier-contact {
  margin-top: 1.5rem;
  margin-bottom: 0;
  color: var(--color-moss);
  font-size: 0.85rem;
  line-height: 1.5;
}

.tier-disclaimer {
  margin-top: 1.25rem;
  margin-bottom: 0;
  color: var(--color-brass);
  font-size: 0.85rem;
  line-height: 1.5;
}

@media (max-width: 640px) {
  #subscribe-title {
    font-size: 2rem;
  }
}

/* Offsets the jump target so the fixed nav/frontmatter bars don't cover the
   heading when the pricing FAB scrolls it to the top of the viewport. */
#pricing-title {
  scroll-margin-top: 6rem;
}

/* Beside the site-wide back-to-top button (back-to-top.vue), not on it. */
.pricing-fab {
  position: fixed;
  right: 5rem;
  bottom: 1.25rem;
  z-index: 15;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.75rem 1.25rem;
  border: 1px solid var(--color-terracotta);
  border-radius: 999px;
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
  text-decoration: none;
  box-shadow:
    0 4px 14px rgba(0, 0, 0, 0.18),
    0 1px 3px rgba(0, 0, 0, 0.1);
  transition:
    transform 0.25s ease,
    box-shadow 0.25s ease,
    background 0.2s ease;
}

.pricing-fab:hover,
.pricing-fab:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
  transform: translateY(-2px);
  box-shadow:
    0 6px 18px rgba(0, 0, 0, 0.22),
    0 2px 6px rgba(0, 0, 0, 0.12);
}

@media (max-width: 640px) {
  .pricing-fab {
    right: 5rem;
    bottom: 1.25rem;
    padding: 0.65rem 1rem;
    font-size: 0.9rem;
  }
}
</style>
