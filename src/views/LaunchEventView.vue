<script setup lang="ts">
const registrationUrl =
  'https://events.teams.microsoft.com/event/a988091b-b675-46cc-ae0e-c60ce700cb30@ba9f06b9-be9c-4f8f-a035-ed28c29018b7?source=copyLinkLegacyShareLinkDialog'

interface ProgramRow {
  time: string
  speaker: string
  segment: string
}

const program: ProgramRow[] = [
  {
    time: '9:45–9:55',
    speaker:
      'Mahmoud Mohieldin, UN Special Envoy on Financing the 2030 Agenda for Sustainable Development (moderator)',
    segment:
      'Welcome and a policy perspective on remittances and diaspora finance in financing the SDGs',
  },
  {
    time: '9:55–10:05',
    speaker:
      'Dilip Ratha, CEO, Ratha Global · Chairman, <a href="https://nexteraglobal.io/" target="_blank" rel="noopener">Nextera Global</a>',
    segment: 'Global Remittances Report',
  },
  {
    time: '10:05–10:15',
    speaker: 'Richard Meszaros, North America Head of Cross-Border Money Movement, Visa',
    segment: 'Industry perspective',
  },
  {
    time: '10:15–10:25',
    speaker: 'All speakers',
    segment: 'Questions from audience',
  },
  {
    time: '10:25–10:30',
    speaker: 'Mahmoud Mohieldin',
    segment: 'Concluding remarks',
  },
]
</script>

<template>
  <main class="page-content">
    <section class="event-intro" aria-labelledby="event-title">
      <div class="content-container">
        <p class="eyebrow">
          Virtual launch event
          <span class="eyebrow-divider">&middot;</span>
          Wednesday, December 16, 2026 &middot; 9:45&ndash;10:25 a.m. EST
        </p>
        <h1 id="event-title">Global Remittances Report: Virtual Launch Event</h1>
        <p class="event-subtitle">Remittances and Diaspora Finance in a Fractured World</p>
        <p class="event-tagline">A Trillion and Rising</p>

        <p>
          In 2026, remittance flows to low- and middle-income countries (LMICs) exceeded foreign
          direct investment and official development assistance combined.
        </p>
        <p>
          The Global Remittances Report (GRR) addresses three key elements of the diaspora economy:
          remittances, migration and diaspora investment. This first edition covers all 218
          economies, not only LMICs. It:
        </p>
        <ul>
          <li>explains what drove remittance growth in 2026;</li>
          <li>presents new bilateral migration and remittance matrices;</li>
          <li>reviews the cost of sending money;</li>
          <li>tracks policy and regulatory changes;</li>
          <li>
            assesses diaspora finance, including updated estimates of diaspora income and savings;
          </li>
          <li>assesses risks to the outlook for 2027.</li>
        </ul>
        <p>
          The session pairs the report's main findings with an industry view of cross-border
          payments to families, from Visa, and provides a policy perspective on the role of
          remittances and diaspora finance in financing the Sustainable Development Goals.
        </p>

        <div class="event-register">
          <a
            class="button event-register-cta"
            :href="registrationUrl"
            target="_blank"
            rel="noopener"
            >Register for the event</a
          >
          <p class="event-register-note">
            Registering asks for your name and a few details, then emails you the link to join.
          </p>
        </div>
      </div>
    </section>

    <section aria-labelledby="program-title">
      <div class="content-container">
        <h2 id="program-title">Program</h2>
        <div class="program-table-wrap">
          <table class="program-table">
            <thead>
              <tr>
                <th scope="col">Time (EST)</th>
                <th scope="col">Speaker</th>
                <th scope="col">Segment</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in program" :key="row.time + row.segment">
                <td>{{ row.time }}</td>
                <td v-html="row.speaker" />
                <td>{{ row.segment }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section aria-labelledby="speakers-title">
      <div class="content-container">
        <h2 id="speakers-title">Speaker bios</h2>

        <div class="speaker">
          <h3 class="speaker-name">
            Mahmoud Mohieldin <span class="speaker-role">(moderator)</span>
          </h3>
          <p>
            Mahmoud Mohieldin has been the UN Secretary-General's Special Envoy on Financing the
            2030 Agenda for Sustainable Development since February 2020 and co-leads the
            Secretary-General's expert group on debt solutions. He was Egypt's Minister of
            Investment from 2004 to 2010 and later World Bank Group Managing Director and Senior
            Vice President for the 2030 Development Agenda, UN Relations and Partnerships. He was
            the UN Climate Change High-Level Champion for COP27.
          </p>
        </div>

        <div class="speaker">
          <h3 class="speaker-name">Dilip Ratha</h3>
          <p>
            Dilip Ratha is Founder and CEO of Ratha Global and chairman of
            <a href="https://nexteraglobal.io/" target="_blank" rel="noopener">Nextera Global</a>.
            His career spans more than three decades
            at the World Bank, MIGA, investment banking and academia. He led 40 editions of the
            World Bank's Migration and Development Brief, compiled the first global tally of
            remittance flows, and proposed the remittances definition adopted in the IMF's Balance
            of Payments Manual. He developed the bilateral remittance matrix in 2007, pioneered
            diaspora bonds, and founded KNOMAD and the African Institute for Remittances. His TED
            talk on remittances has been viewed more than 1.5 million times.
          </p>
        </div>

        <div class="speaker">
          <h3 class="speaker-name">Richard Meszaros</h3>
          <p>
            Richard Meszaros is North America Head of Cross-Border Money Movement at Visa. Visa
            Direct, Visa's real-time payments platform, reaches more than 200 countries and
            territories and 160 currencies. He brings over 20 years of experience building and
            growing digital businesses for global brands, with leadership roles at Accenture,
            MoneyGram International and US Bank.
          </p>
        </div>
      </div>
    </section>

    <section aria-labelledby="audience-title">
      <div class="content-container">
        <h2 id="audience-title">Audience</h2>
        <p>The session is aimed at:</p>
        <ul>
          <li>
            The money movement industry (remittance and payment companies, banks, credit
            cooperatives and investors)
          </li>
          <li>Governments, policymakers and central banks</li>
          <li>Multilateral development banks, UN agencies and international organizations</li>
          <li>Foundations, philanthropic organizations and civil society</li>
        </ul>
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

.content-container {
  max-width: 52rem;
  margin: 0 auto;
}

.event-subtitle {
  margin: 0.75rem 0 0;
  font-family: var(--font-serif);
  font-size: 1.3rem;
  color: var(--color-indigo);
}

.event-tagline {
  margin: 0.2rem 0 1.25rem;
  color: var(--color-terracotta);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  font-size: 0.85rem;
}

.event-register {
  margin-top: 1.75rem;
  padding-top: 1.75rem;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
  text-align: center;
}

.event-register-cta {
  border-color: var(--color-terracotta);
  background: var(--color-terracotta);
  color: var(--color-paper);
  font-weight: 700;
}

.event-register-cta:hover,
.event-register-cta:focus-visible {
  color: var(--color-paper);
  background: #a24e38;
}

.event-register-note {
  margin: 0.75rem 0 0;
  color: var(--color-moss);
  font-size: 0.85rem;
}

.program-table-wrap {
  overflow-x: auto;
  margin-top: 1.5rem;
}

.program-table {
  width: 100%;
  min-width: 36rem;
  border-collapse: collapse;
  background: rgba(36, 59, 83, 0.05);
}

.program-table th,
.program-table td {
  padding: 0.85rem 1rem;
  text-align: left;
  vertical-align: top;
  font-weight: 400;
  font-size: 0.92rem;
}

.program-table thead th {
  border-bottom: 2px solid var(--color-brass);
  color: var(--color-indigo);
  font-weight: 700;
}

.program-table tbody tr {
  border-top: 1px solid rgba(168, 137, 88, 0.35);
}

.program-table tbody td:first-child {
  white-space: nowrap;
  color: var(--color-moss);
}

.speaker {
  margin-top: 1.75rem;
  padding-top: 1.75rem;
  border-top: 1px solid rgba(168, 137, 88, 0.35);
}

.speaker:first-of-type {
  margin-top: 1.5rem;
  padding-top: 0;
  border-top: none;
}

.speaker-name {
  margin: 0 0 0.5rem;
  font-size: 1.1rem;
}

.speaker-name::after {
  display: none;
}

.speaker-role {
  color: var(--color-moss);
  font-weight: 400;
  font-size: 0.85rem;
}
</style>
