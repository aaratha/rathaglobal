// The longer descriptions behind each item's "More info" button on
// Publications (components/product-info.vue), keyed by product slug.
// Moved here from the old Subscribe page's Report and Database sections.
// No prices here, ever: this repository is public.

export interface InfoParagraph {
  // A bold lead-in, e.g. "Country data."
  lead?: string
  text: string
}

export interface ProductInfo {
  title: string
  paragraphs: InfoParagraph[]
}

const DATABASE_INTRO: InfoParagraph = {
  text: "The Global Remittances Database (GRD) provides the numbers behind the Global Remittances Report in ready-to-use files, on consistent definitions across years and editions. Remittances are measured as personal transfers plus compensation of employees, following the IMF's Balance of Payments Manual (BPM6).",
}

const REPORT: ProductInfo = {
  title: 'The Global Remittances Report',
  paragraphs: [
    {
      text: 'The December 2026 edition runs to 63 pages in four parts, with annexes on data and methodology, country classifications and the 10 largest recipients and senders.',
    },
    {
      lead: 'Part 1: global and regional trends and outlook.',
      text: 'Estimates of inward and outward flows for the current year and forecasts for the next year; the drivers behind them, from jobs and wages in host economies to oil prices, exchange rates, conflicts and sanctions, and immigration policy; and regional trends.',
    },
    {
      lead: 'Part 2: corridors, costs and channels.',
      text: 'The main corridors, drawing on the bilateral remittance matrix; the cost of sending money; and the shift from cash to digital channels.',
    },
    {
      lead: 'Part 3: policy and regulatory watch.',
      text: 'Taxes and exchange controls, migration policy, aid cuts, wars and conflicts, and stablecoins and digital assets.',
    },
    {
      lead: 'Part 4: diaspora finance.',
      text: "This edition's special focus: how diaspora savings can support economic stability in emerging and developing economies, including India's 2026 FCNR(B) deposit swap, diaspora bonds and remittance-backed financing.",
    },
  ],
}

// Shared by both tiers' time series; only the coverage line differs
// (Terms v1.1 sections 3.2-3.3: Professional has no forecast).
const COUNTRY_GAPS: InfoParagraph = {
  text: 'Only 150 economies report 2025 inflows, and 154 report outflows. Ratha Global fills the gaps for the 68 economies without official data, with documented estimates, including for Afghanistan, Cuba, Myanmar, Syria, Viet Nam and Yemen.',
}
const COUNTRY_FLAGS: InfoParagraph = {
  text: 'Every value is flagged by source, so official figures and estimates are always distinguishable. The series are refreshed with every edition, months before official balance-of-payments data for the latest year are released.',
}

const COUNTRY_DATA_PRO: ProductInfo = {
  title: 'Country Time Series Pro',
  paragraphs: [
    DATABASE_INTRO,
    {
      lead: 'Country data.',
      text: 'Annual inward and outward remittances for 218 economies from 2000 to 2025, with remittances as a share of GDP for 2025 and Ratha Global estimates for 2026. Forecasts are in the Enterprise edition.',
    },
    COUNTRY_GAPS,
    COUNTRY_FLAGS,
  ],
}

const COUNTRY_DATA_ENTERPRISE: ProductInfo = {
  title: 'Country Time Series Enterprise',
  paragraphs: [
    DATABASE_INTRO,
    {
      lead: 'Country data.',
      text: 'Annual inward and outward remittances for 218 economies from 2000 to 2025, with remittances as a share of GDP for 2025, Ratha Global estimates for 2026 and a forecast for 2027.',
    },
    COUNTRY_GAPS,
    COUNTRY_FLAGS,
  ],
}

const BILATERAL_DATA: ProductInfo = {
  title: 'Bilateral Remittance Matrix',
  paragraphs: [
    DATABASE_INTRO,
    {
      lead: 'Bilateral data.',
      text: 'A bilateral migration matrix of 313 million migrants in about 11,500 origin–destination corridors, built from the latest censuses, population registers and work-permit statistics. From it, a bilateral remittance matrix estimates flows in about 9,400 corridors among the 218 economies, using a method developed by Dilip Ratha in 2007.',
    },
    {
      text: 'Both matrices are updated about twice a year, whenever a new edition of the Global Remittances Report is published.',
    },
  ],
}

export const PRODUCT_INFO: Record<string, ProductInfo> = {
  'grr-report': REPORT,
  'country-time-series': COUNTRY_DATA_PRO,
  'country-time-series-enterprise': COUNTRY_DATA_ENTERPRISE,
  'bilateral-remittance-matrix': BILATERAL_DATA,
}
