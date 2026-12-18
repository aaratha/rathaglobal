<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <main class="page-content">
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
          Access ranges from a free open-access tier to enterprise licenses &mdash; see
          <RouterLink to="/publications">Publications</RouterLink>, or contact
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

.tier-notes {
  margin-top: 2.5rem;
  padding-top: 1.75rem;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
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

</style>
