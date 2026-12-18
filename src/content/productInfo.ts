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
      text: 'Each edition runs to about 35 pages in two parts, plus data annexes.',
    },
    {
      lead: 'Part 1: global and regional trends and outlook.',
      text: 'Estimates of inward and outward flows for the current year and forecasts for the next year; the drivers behind them, from jobs and wages in host economies to oil prices, exchange rates, conflicts and sanctions, and immigration policy; regional trends; corridors, drawing on the bilateral remittance matrix; and the cost of sending money.',
    },
    {
      lead: 'Part 2: diaspora finance.',
      text: "This edition's special focus: how diaspora savings can support economic stability in emerging and developing economies, including a look at India's 2026 FCNR(B) deposit swap.",
    },
  ],
}

const COUNTRY_DATA: ProductInfo = {
  title: 'Country Time Series',
  paragraphs: [
    DATABASE_INTRO,
    {
      lead: 'Country data.',
      text: 'Annual remittance inflows for 218 economies from 2000 to 2025, with remittances as a share of GDP for 2025, Ratha Global estimates for the current year and a forecast for the next. Only 150 economies report 2025 inflows, and 154 report outflows. Ratha Global fills the gaps for the 68 economies without official data, with documented estimates, including for Afghanistan, Cuba, Myanmar, Syria, Viet Nam and Yemen.',
    },
    {
      text: 'Every value is flagged by source, so official figures and estimates are always distinguishable. The series are refreshed with every edition, months before official balance-of-payments data for the latest year are released.',
    },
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
  'country-time-series': COUNTRY_DATA,
  'country-time-series-enterprise': COUNTRY_DATA,
  'bilateral-remittance-matrix': BILATERAL_DATA,
}
