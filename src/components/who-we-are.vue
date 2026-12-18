<script setup lang="ts">
// The firm and founder description, shared by the home page's WHO WE ARE
// section and the About page, so the two never drift apart.
</script>

<template>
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
</template>

<style scoped>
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
</style>
