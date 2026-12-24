export interface SolutionBullet {
  bold?: string
  text: string
}

export interface SolutionCategory {
  heading: string
  bullets: SolutionBullet[]
}

export interface SolutionPage {
  slug: string
  title: string
  description: string
  intro: string
  categories: SolutionCategory[]
}

export const solutions: Record<string, SolutionPage> = {
  remittances: {
    slug: 'remittances',
    title: 'Solutions for Remittance and Payment Companies',
    description:
      'Ratha Global helps remittance and payment companies size growth opportunities, target corridors, shape policy, find partners, raise capital, and show impact.',
    intro:
      'Ratha Global is a one-stop shop for remittance data, analysis and advice. Led by Dilip Ratha, the firm helps remittance companies find and size growth opportunities, base decisions on reliable evidence, and build the partnerships, products and policy support they need to grow.',
    categories: [
      {
        heading: 'Know Your Markets',
        bullets: [
          {
            bold: 'Global Remittances Database',
            text: 'track flows for 200 countries, with annual data for every year since 2000, current-year estimates and next-year forecasts',
          },
          {
            bold: 'Bilateral Remittance Matrix',
            text: 'size every corridor and see where flows are growing',
          },
          {
            bold: 'Global Remittances Report',
            text: 'stay ahead of trends, every May and November',
          },
          {
            bold: 'Gap-filling estimates',
            text: 'reliable figures where official data are missing or late',
          },
          {
            bold: 'Finance Factsheets',
            text: 'quick comparisons of remittances and other financial flows, by country and region',
          },
        ],
      },
      {
        heading: 'Target Growth Corridors',
        bullets: [
          { text: 'Identify and prioritize high-growth corridors' },
          { text: 'Build business cases with custom projections' },
          {
            text: 'Plan for shifts driven by aging, income gaps, technology, climate and conflict',
          },
        ],
      },
      {
        heading: 'Shape the Policy Agenda',
        bullets: [
          { text: 'Make your case to central banks and regulators with independent evidence' },
          { text: 'Navigate remittance and diaspora finance policy' },
        ],
      },
      {
        heading: 'Find the Right Partners',
        bullets: [
          { text: 'Identify and vet payout, banking and investment partners' },
          {
            text: 'Reach central banks, governments, banks, investors and fintechs through our global network',
          },
        ],
      },
      {
        heading: 'Offer More Than Transfers',
        bullets: [
          {
            text: 'Add savings, investment and diaspora bond products to your remittance channels',
          },
        ],
      },
      {
        heading: 'Raise Capital',
        bullets: [
          { text: 'Back your fundraising with credible market evidence' },
          { text: 'Connect with investors and development finance institutions' },
        ],
      },
      {
        heading: 'Show Your Impact',
        bullets: [
          { text: 'Measure and report the development impact of the flows you carry' },
          {
            text: 'Strengthen governance with independent board service and advice to senior management',
          },
        ],
      },
      {
        heading: 'Lead the Conversation',
        bullets: [
          {
            text: 'Keynotes by Dilip Ratha at your events, and briefings for your board and leadership',
          },
          { text: 'Co-branded research that positions you as an industry leader' },
        ],
      },
    ],
  },

  'diaspora-finance': {
    slug: 'diaspora-finance',
    title: 'Solutions for Diaspora Bonds and Diaspora Finance',
    description:
      'Ratha Global helps governments, banks and development institutions size diaspora opportunities, design instruments, lower the cost of capital, and reach diaspora investors.',
    intro:
      'Ratha Global helps governments, banks and development institutions turn diaspora savings into development finance. Led by Dilip Ratha, who pioneered the implementation of diaspora bonds, the firm combines authoritative data, deep market experience and a worldwide network to design, price and place diaspora finance instruments.',
    categories: [
      {
        heading: 'Size the Opportunity',
        bullets: [
          {
            bold: 'Diaspora savings',
            text: 'estimate how much your diaspora could invest, by country of residence',
          },
          {
            bold: 'Migration and remittance data',
            text: 'see where your diaspora lives and how much it sends home',
          },
          { bold: 'Market sounding', text: 'test investor appetite before you issue' },
        ],
      },
      {
        heading: 'Design the Instrument',
        bullets: [
          { text: 'Estimate shadow sovereign ratings where none exist or are outdated' },
          { text: 'Decide where, when and how to issue, register and list bonds' },
          { text: 'Meet registration and disclosure requirements in host countries' },
        ],
      },
      {
        heading: 'Lower the Cost of Capital',
        bullets: [
          { text: 'Use guarantees, co-funding and blended finance to enhance credit' },
          { text: 'Raise funds against future remittance flows through securitization' },
        ],
      },
      {
        heading: 'Reach Diaspora Investors',
        bullets: [
          {
            text: 'Connect with investment banks, development finance institutions and guarantors',
          },
          { text: 'Bring together governments, central banks and diaspora organizations' },
        ],
      },
      {
        heading: 'Build Capacity',
        bullets: [
          { text: 'Training for finance ministries, central banks and debt managers' },
          { text: 'Keynotes by Dilip Ratha at your events, and briefings for your leadership' },
        ],
      },
    ],
  },

  'structured-finance': {
    slug: 'structured-finance',
    title: 'Solutions for Structured Finance and Guarantees',
    description:
      'Ratha Global helps governments, banks and companies size markets, unlock future flows, enhance credit, access capital markets, and build capacity.',
    intro:
      'Ratha Global helps governments, banks and companies in emerging and developing economies raise capital on better terms, especially when conventional market access is constrained. Led by Dilip Ratha, whose career spans the World Bank, MIGA and investment banking, the firm designs securitizations, guarantees and other credit enhancements that meet the requirements of international investors.',
    categories: [
      {
        heading: 'Market Size and Trends',
        bullets: [
          {
            text: 'Estimate the size of the market for infrastructure, green and other specific types of finance',
          },
          { text: 'Analyze recent trends and the outlook' },
          { text: 'Identify upside and downside risks to the outlook' },
        ],
      },
      {
        heading: 'Unlock Future Flows',
        bullets: [
          {
            bold: 'Future-flow securitization',
            text: 'raise funds against remittances, export receivables and other hard-currency flows',
          },
          {
            bold: 'Receivables analysis',
            text: 'identify, size and stress-test eligible flows',
          },
          {
            bold: 'Ratings uplift',
            text: 'structure deals that can be rated above the sovereign ceiling',
          },
        ],
      },
      {
        heading: 'Enhance Credit',
        bullets: [
          {
            text: 'Secure partial credit and political risk guarantees from development finance institutions',
          },
          { text: 'Share risk through blended finance and co-funding' },
          { text: 'Choose the enhancement that lowers cost the most' },
        ],
      },
      {
        heading: 'Credit Ratings',
        bullets: [
          { text: 'Estimate shadow sovereign ratings where none exist or are outdated' },
          { text: 'Prepare for first-time or improved credit ratings' },
        ],
      },
      {
        heading: 'Access Capital Markets',
        bullets: [
          {
            text: 'Decide where, when and how to issue, register and list bonds, drawing on research on bond spreads',
          },
          { text: 'Benchmark pricing against comparable issuers' },
        ],
      },
      {
        heading: 'Find the Right Partners',
        bullets: [
          {
            text: 'Connect with investment banks, guarantors, development finance institutions and investors',
          },
        ],
      },
      {
        heading: 'Build Capacity',
        bullets: [
          { text: 'Training for finance ministries, debt managers and banks' },
          { text: 'Keynotes by Dilip Ratha at your events, and briefings for your leadership' },
        ],
      },
    ],
  },

  'credit-ratings': {
    slug: 'credit-ratings',
    title: 'Solutions for Credit Ratings',
    description:
      'Ratha Global helps governments, development banks and guarantee agencies estimate shadow ratings, compare risk, review internal ratings, price risk, lift ratings, and access capital markets.',
    intro:
      'Ratha Global helps governments, development banks and guarantee agencies measure and price credit risk, especially where ratings are missing, outdated or hard to compare. Led by Dilip Ratha, who built models to predict sovereign ratings for countries that lack them, the firm combines rigorous models, authoritative data and deep market experience to support better-priced access to capital.',
    categories: [
      {
        heading: 'Shadow Sovereign Ratings',
        bullets: [
          {
            bold: 'Prediction',
            text: 'estimate ratings for countries that have none or have outdated ones',
          },
          {
            bold: 'Scenarios',
            text: 'see how ratings could change with economic, fiscal and external shocks',
          },
          { bold: 'Market debut', text: 'prepare for a first rating or a return to markets' },
        ],
      },
      {
        heading: 'Relative Risk Ratings',
        bullets: [
          { text: 'Compare risk across countries, sectors and instruments on a common scale' },
          { text: 'Rank borrowers and projects that lack agency ratings' },
          { text: 'Factor remittances and diaspora flows into assessments of external resilience' },
        ],
      },
      {
        heading: 'Internal Ratings Review',
        bullets: [
          { text: 'Assess the internal rating models of development banks and guarantee agencies' },
          { text: 'Test ratings against agency ratings, market spreads and default history' },
          { text: 'Recommend improvements to calibration and governance' },
        ],
      },
      {
        heading: 'Risk-Based Pricing',
        bullets: [
          { text: 'Review loan and guarantee pricing against risk and market benchmarks' },
          { text: 'Price credit enhancements and guarantees' },
          { text: 'Benchmark bond pricing against comparable issuers' },
        ],
      },
      {
        heading: 'Ratings Uplift',
        bullets: [
          {
            text: 'Structure future-flow securitizations that can be rated above the sovereign ceiling',
          },
          {
            text: 'Secure partial credit and political risk guarantees from development finance institutions',
          },
          { text: 'Choose the enhancement that lowers cost the most' },
        ],
      },
      {
        heading: 'Access Capital Markets',
        bullets: [
          {
            text: 'Decide where, when and how to issue, register and list bonds, drawing on research on bond spreads',
          },
        ],
      },
      {
        heading: 'Build Capacity',
        bullets: [
          { text: 'Training for finance ministries, debt managers and risk teams' },
          { text: 'Keynotes by Dilip Ratha at your events, and briefings for your leadership' },
        ],
      },
    ],
  },

  'migration-development': {
    slug: 'migration-development',
    title: 'Solutions for Migration and Development',
    description:
      'Ratha Global helps governments and development institutions use data and evidence, reduce recruitment costs, design strategies, facilitate remittances, and find partners.',
    intro:
      "Ratha Global helps governments, development institutions and other stakeholders make migration work for development. Led by Dilip Ratha, who compiled the first global tally of remittances and led 40 editions of the World Bank's Migration and Development Brief, the firm combines authoritative data, original research and a worldwide network to turn evidence into policy and action.",
    categories: [
      {
        heading: 'Data and Evidence',
        bullets: [
          {
            bold: 'Bilateral migration matrix',
            text: 'migrant stocks by origin and destination for 217 economies',
          },
          {
            bold: 'Bilateral remittance matrix',
            text: 'remittance flows by sending and receiving country',
          },
          {
            bold: 'Migration and Remittances Factbook',
            text: 'country profiles for 217 economies',
          },
          {
            bold: 'Global Remittances Report and Database',
            text: 'remittance flows, estimates and forecasts for every country',
          },
        ],
      },
      {
        heading: 'Trends and Outlook',
        bullets: [
          { text: 'Analyze trends in migration and remittances' },
          { text: 'Assess shifts driven by aging, income gaps, technology, climate and conflict' },
        ],
      },
      {
        heading: 'Reduce Recruitment Costs',
        bullets: [
          { text: 'Measure worker-paid recruitment costs (SDG indicator 10.7.1)' },
          { text: 'Design surveys to monitor costs by corridor' },
          { text: 'Identify policies that lower costs for workers' },
        ],
      },
      {
        heading: 'Development Strategies',
        bullets: [
          { text: 'Design national strategies on migration, remittances and diaspora engagement' },
          {
            text: 'Mobilize diaspora savings and investment, including through diaspora bonds',
          },
        ],
      },
      {
        heading: 'Facilitate Remittances',
        bullets: [
          { text: 'Lower the cost of sending money and widen access to formal channels' },
          {
            text: 'Promote competition and digital channels, and link remittances to financial inclusion',
          },
          { text: 'Improve the measurement of remittances in the balance of payments' },
        ],
      },
      {
        heading: 'Find the Right Partners',
        bullets: [
          {
            text: 'Connect with governments, central banks, development institutions, UN agencies and the private sector',
          },
        ],
      },
      {
        heading: 'Build Capacity',
        bullets: [
          {
            text: 'Training for statistical offices, central banks and ministries on migration and remittance data',
          },
          { text: 'Keynotes by Dilip Ratha at your events, and briefings for your leadership' },
        ],
      },
    ],
  },
}
