// The cover-page/LICENSE.txt content stamped onto downloads, condensed
// from the IP notices counsel drafted for each product type (see
// ~/Downloads/IP_Notice_{A,B,C}_*.docx at the time this was written) -
// their own "how to use" placement notes and short-notice tables are
// left out here since those are for other surfaces (page footers, chart
// captions, the site footer), not this cover page itself. Legal
// substance is kept in full; nothing here paraphrases a term away.
//
// Structured (title/meta/badge/sections) rather than one text blob so
// index.ts can render real hierarchy - a title, an accent rule, a
// highlighted "Licensed to" line, bold section headings - instead of a
// flat wall of text; noticeToPlainText() below renders the same
// structure for the LICENSE.txt case, where there's no page layout to
// speak of, just section headers as a plain-text reader would expect.
//
// TERMS_URL stands in for the separate "Registration Terms" /
// "Subscription and License Terms" the source notices each reference by
// [URL] - this site has one combined Terms of Service page, not three,
// so all three point there.
const TERMS_URL = 'https://www.rathaglobal.com/terms'

// Only one edition exists yet - revisit this once a second one ships
// (June 2027), ideally by reading it from the product/purchase instead
// of hardcoding it here.
const CURRENT_EDITION = 'December 2026 edition'

export function capitalizeTier(tier: string | null): string {
  if (!tier) return 'Licensed'
  return tier.charAt(0).toUpperCase() + tier.slice(1)
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
}

export interface NoticeSection {
  heading?: string
  body: string
}

export interface NoticeDoc {
  title: string
  meta: string
  badge?: string
  sections: NoticeSection[]
}

const COPYRIGHT_LINE = '© 2026 Ratha Global LLC · contact@rathaglobal.com · rathaglobal.com'

interface LicenseFields {
  licensee: string
  tier: string | null
  licenseNumber: string | null
  date: Date
}

// Notice A - Global Remittances Report (Open Access). No "Licensed to"
// badge of its own (unlike B/C) - the per-page footer stamp already
// carries that for every tier.
export function openAccessNotice(): NoticeDoc {
  return {
    title: 'Global Remittances Report — Open Access Notice',
    meta: COPYRIGHT_LINE,
    sections: [
      {
        body: 'The Global Remittances Report is published by Ratha Global LLC ("Ratha Global"). The full report, Global Remittances Report Pro, and the Global Remittances Database are available to licensed subscribers. Ratha Global is an independent firm.',
      },
      {
        body: 'The findings, interpretations and conclusions in this work are those of the authors. Remittance figures for the latest year, and all estimates and forecasts, are produced by Ratha Global using its own data and methods. They may be revised.',
      },
      {
        body: 'Ratha Global does not guarantee the accuracy, completeness or timeliness of the data in this work. This work is provided "as is", for information only. It is not investment, financial, legal or tax advice. Ratha Global accepts no liability for any loss arising from any use of this work. The boundaries, colors, names and other information shown on any map in this work do not imply any judgment on the legal status of any territory, or any endorsement or acceptance of such boundaries.',
      },
      {
        heading: 'Rights and permissions',
        body: 'Following registration on the Ratha Global website and subject to the Ratha Global Registration Terms, users may access, download, read, cite and share this report for non-commercial purposes, with attribution as set out below. Reproduction of individual charts or tables requires prior written permission from Ratha Global. Any copy shared must be unchanged and complete, with this notice intact. This report may not be sold, sublicensed, altered, translated or adapted without prior written permission from Ratha Global, except as permitted by applicable law. Registration does not grant any ownership rights, and it does not give access to Global Remittances Report Pro or the Global Remittances Database.',
      },
      {
        heading: 'Commercial use',
        body: "Except for attribution and uses permitted by applicable law, commercial reproduction, redistribution or incorporation of protected report content or substantial licensed data extracts into any paid product, database, dashboard, platform, publication, consulting deliverable or service requires Ratha Global's prior written permission. The license does not authorize uploading the report or data to artificial-intelligence or machine-learning systems, or using them to train, fine-tune, test, evaluate or prompt such systems, or for automated text or data mining. Ratha Global expressly reserves its rights in relation to text and data mining, including under Article 4(3) of EU Directive 2019/790, to the extent applicable.",
      },
      {
        heading: 'Attribution',
        body: 'Please cite the work as follows: Ratha, Dilip. 2026. "Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and Rising." Global Remittances Report No. 1, December 2026. Ratha Global, Washington, D.C. Where figures are modified or independently calculated, this must be made clear. Attribution does not itself authorize a use otherwise restricted by this notice.',
      },
      {
        heading: 'Translations',
        body: 'Translations of this work require prior written permission from Ratha Global, except as permitted by applicable law. Any authorized translation must include: "This translation was not created by Ratha Global and is not an official translation. Ratha Global is not liable for any content or error in this translation."',
      },
      {
        heading: 'Third-party content',
        body: 'Ratha Global does not necessarily own every component of this work. It does not warrant that the use of any third-party-owned component will not infringe the rights of those third parties. The risk of claims resulting from such infringement rests solely with you. If you wish to reuse a component, it is your responsibility to determine whether permission is needed and to obtain it from the owner.',
      },
      {
        heading: 'Trademarks',
        body: 'Ratha Global™, Global Remittances Report™ and Global Remittances Database™ are trademarks of Ratha Global LLC. No license under this notice grants the right to use those marks or to suggest that Ratha Global endorses you or your use.',
      },
      {
        body: `All other rights are reserved. Questions about rights and licenses: contact@rathaglobal.com. Access to downloadable materials is subject to the Ratha Global Registration Terms at ${TERMS_URL}.`,
      },
    ],
  }
}

// Notice B - Global Remittances Report Pro (the paid, subscriber edition).
export function proNotice({ licensee, tier, licenseNumber, date }: LicenseFields): NoticeDoc {
  return {
    title: 'Global Remittances Report Pro — License Notice',
    meta: COPYRIGHT_LINE,
    badge: `Licensed to: ${licensee} · Tier: ${capitalizeTier(tier)} · Edition: ${CURRENT_EDITION} · License no. ${licenseNumber ?? 'N/A'} · ${formatDate(date)}`,
    sections: [
      {
        body: `Global Remittances Report Pro (the "Report"), the subscriber edition of the Global Remittances Report, including Insights and Regional Annexes where included in the purchased offering, is a copyrighted work and proprietary commercial product of Ratha Global LLC ("Ratha Global"). It is protected by the copyright laws of the United States, by international treaties and by the laws of other countries. The Report is licensed, not sold. Your use is governed by the Ratha Global Subscription and License Terms at ${TERMS_URL} (the "Terms"), accepted at purchase. If this notice and the Terms differ, the Terms prevail.`,
      },
      {
        heading: 'License',
        body: "Ratha Global grants the subscriber named above a limited, non-exclusive, non-transferable, non-sublicensable and revocable license to read and use the purchased Report for the subscriber's own internal purposes. The Professional tier is limited to one named user, who may keep and use the purchased edition without time limit. The Enterprise tier permits up to 10 named users within one organization to use the Report internally; named users may be reassigned; use by affiliated entities, external advisers or contractors is not included unless expressly authorized in the Terms or in writing. A purchase covers only the edition or editions specified at purchase and does not include later editions or updates. No other right or license is granted, by implication or otherwise.",
      },
      {
        heading: 'Prohibited uses',
        body: "Except as permitted in writing by Ratha Global, you may not, in whole or in part: copy, reproduce, print in multiple copies, forward, share, lend, sell, resell, sublicense or otherwise distribute the Report to persons other than authorized users; post or store it anywhere accessible to persons other than authorized users; extract, reproduce or republish its protected text, tables, charts, estimates, forecasts or substantial data extracts beyond limited permitted citations; upload it to any artificial-intelligence or machine-learning system, or use it to train, fine-tune, test, evaluate or prompt such a system, or for any text or data mining (Ratha Global expressly reserves these rights, including under Article 4(3) of EU Directive 2019/790); remove, alter or obscure any copyright notice, license information or watermark; translate, adapt, summarize for redistribution or create any derivative work from the Report; or use the Report to create or support any product or service that competes with Ratha Global.",
      },
      {
        heading: 'External citations and permissions',
        body: "Subscribers may identify the Report as a source and cite individual facts and brief quotations in their own work to the extent permitted by applicable law, with attribution. No permission is granted to reproduce or publish full tables, charts, annexes or substantial excerpts. All subscribers, including Enterprise subscribers, must obtain Ratha Global's prior written permission before reproducing Report content or licensed data extracts in external publications, presentations or client deliverables.",
      },
      {
        heading: 'Attribution',
        body: `Source: Ratha, Dilip. 2026. "Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and Rising." Global Remittances Report Pro, ${CURRENT_EDITION}. Ratha Global, Washington, D.C. Used under license where applicable.`,
      },
      {
        heading: 'Enforcement',
        body: "This copy may carry marks that identify the licensed subscriber. Unauthorized sharing or use may infringe Ratha Global's intellectual property rights and breach the Terms. Subject to the Terms and applicable law, Ratha Global may suspend or terminate access, require deletion of unauthorized copies and seek injunctive relief, damages, costs and legal fees where recoverable. No refund is due on termination for breach where the accepted Terms so provide.",
      },
      {
        heading: 'Disclaimers',
        body: "The Report is provided \"as is\". Ratha Global makes no warranty, express or implied, as to the accuracy, completeness, timeliness or fitness for any purpose of the Report or its data. Estimates and forecasts are produced with Ratha Global's proprietary data and methods; they are uncertain and may be revised. The Report is not investment, financial, legal or tax advice. To the fullest extent permitted by law, Ratha Global's total liability arising from the Report is limited to the fee paid for it. Ratha Global is not liable for any indirect, incidental or consequential loss.",
      },
      {
        body: 'The findings and conclusions are those of the author. Ratha Global is an independent firm. The boundaries, colors, names and other information on any map do not imply any judgment on the legal status of any territory, or any endorsement or acceptance of such boundaries.',
      },
      {
        heading: 'Trademarks',
        body: 'Ratha Global™, Global Remittances Report™, Global Remittances Report Pro™ and Global Remittances Database™ are trademarks of Ratha Global LLC. The Terms are governed by the laws of Maryland, United States.',
      },
      {
        body: 'Permissions, extra licenses and reports of unauthorized copies: contact@rathaglobal.com.',
      },
    ],
  }
}

// Notice C - Global Remittances Database (country time series, forecasts,
// bilateral matrix). Rendered as plain text (see noticeToPlainText) into
// the LICENSE.txt bundled into the zip for every non-PDF download.
export function databaseNotice({ licensee, tier, licenseNumber, date }: LicenseFields): NoticeDoc {
  return {
    title: 'Global Remittances Database — License Notice',
    meta: COPYRIGHT_LINE,
    badge: `Licensed to: ${licensee} · Tier: ${capitalizeTier(tier)} · License no. ${licenseNumber ?? 'N/A'} · Edition: ${CURRENT_EDITION} · Downloaded: ${formatDate(date)}`,
    sections: [
      {
        body: `The Global Remittances Database (the "Database"), including the country time series, estimates, forecasts and bilateral remittance matrix to the extent included in the purchased offering, is the proprietary product of Ratha Global LLC ("Ratha Global"). Ratha Global has made a substantial investment in obtaining, verifying, estimating and presenting its contents. Its original selection, coordination, arrangement and presentation, and proprietary estimates and analytical materials where protectable, are protected by copyright and, where applicable, database rights, trade-secret law and international treaties. The Database is licensed, not sold. Your use is governed by the Ratha Global Subscription and License Terms at ${TERMS_URL} (the "Agreement"), accepted at purchase or subscription. If this notice and the Agreement differ, the Agreement prevails.`,
      },
      {
        heading: 'License',
        body: 'Ratha Global grants the licensee named above a non-exclusive, non-transferable, non-sublicensable and revocable license to access and use the Database solely for internal research, analysis and decision-making, for the edition or editions purchased and during the applicable access term. Professional access is limited to one named user and runs for 12 months from the date of purchase or until the release of the next edition, whichever is later. Enterprise access permits up to 10 named users within one organization, who may be reassigned, to use internally the datasets included in the purchased offering. Affiliates, outside advisers and contractors are excluded unless expressly permitted. Future editions and additional datasets are not included unless purchased. Access credentials may not be shared. No other right or license is granted, by implication or otherwise.',
      },
      {
        heading: 'Internal analysis and external publications',
        body: `Licensed users may analyze the Database and use its contents in internal reports and presentations available only to authorized users. Inclusion of Database extracts, charts, tables, forecasts or licensed datasets in external publications, presentations, client deliverables or services requires prior written permission from Ratha Global, including for Enterprise subscribers, except to the extent independently permitted by applicable law. Any authorized extract must remain within the scope of that permission and must not reproduce a substantial part of the Database or serve as a substitute for it. Required attribution for an authorized extract: Source: Ratha Global, Global Remittances Database, ${CURRENT_EDITION}, reproduced with permission.`,
      },
      {
        heading: 'Prohibited uses',
        body: "Except as permitted in writing by Ratha Global, you may not, in whole or in part: copy, sell, resell, sublicense, publish, transmit or otherwise distribute the Database or any substantial part of it to anyone other than authorized users; post or store it anywhere accessible to anyone other than authorized users; use it or substantial extracts to create, update, validate or support any database, index, model, product or service offered to third parties or that competes with Ratha Global; scrape, crawl or use automated means to access or extract it beyond tools Ratha Global provides; reverse engineer or attempt to derive Ratha Global's estimation methods, models, source data or weights from it; upload it to any artificial-intelligence or machine-learning system, or use it to train, fine-tune, test, evaluate or prompt such a system, or for any unauthorized text or data mining (Ratha Global expressly reserves these rights, including under Article 4(3) of EU Directive 2019/790); remove, alter or obscure any copyright notice, license information or identifying mark; or combine it with other data in a way that allows any substantial part of it to be extracted or reconstructed by third parties.",
      },
      {
        heading: 'Confidentiality and enforcement',
        body: 'The Database, its nonpublic estimates and forecasts, and any undisclosed proprietary methods and source materials are confidential information of Ratha Global and may constitute trade secrets; you must protect them with at least the care used for your own confidential information. Unauthorized use may infringe Ratha Global\'s intellectual property rights and breach the Agreement. Ratha Global may suspend or terminate access, without refund where the Agreement so provides, and seek injunctive relief, damages, costs and legal fees where recoverable. On termination you must cease using and delete all licensed copies of the Database, except as required by law or permitted under the Agreement.',
      },
      {
        heading: 'Disclaimers',
        body: 'The Database is provided "as is", with no warranty as to accuracy, completeness, timeliness or fitness for any purpose. Historical data draw on official sources, which may revise them; estimates and forecasts are uncertain and may be revised without notice. The Database is not investment, financial, legal or tax advice. To the fullest extent permitted by law, Ratha Global\'s total liability arising from the Database is limited to the fees paid for the current term, and excludes indirect, incidental or consequential loss or loss of profits or data.',
      },
      {
        body: 'Ratha Global is an independent firm. Country names and groupings do not imply any judgment on the legal status of any territory.',
      },
      {
        heading: 'Trademarks',
        body: 'Ratha Global™, Global Remittances Report™, Global Remittances Report Pro™ and Global Remittances Database™ are trademarks of Ratha Global LLC. The Agreement is governed by the laws of Maryland, United States.',
      },
      {
        body: 'Permissions, extra licenses and reports of unauthorized copies: contact@rathaglobal.com.',
      },
    ],
  }
}

// Plain-text rendering of a NoticeDoc, for LICENSE.txt (no page layout to
// speak of - just headers a plain-text reader would expect).
export function noticeToPlainText(doc: NoticeDoc): string {
  const lines: string[] = [doc.title, '='.repeat(doc.title.length), '', doc.meta]
  if (doc.badge) lines.push('', doc.badge)
  for (const section of doc.sections) {
    lines.push('')
    if (section.heading) {
      lines.push(section.heading.toUpperCase(), '-'.repeat(section.heading.length))
    }
    lines.push(section.body)
  }
  lines.push('')
  return lines.join('\n')
}
