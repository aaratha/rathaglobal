// Deploy via the Supabase Dashboard: Edge Functions -> Deploy a new function
// -> name it "download-product" -> paste this folder's contents, or
// `supabase functions deploy download-product`.
//
// Streams a product's file back to the signed-in caller, identified
// either way: a PDF gets a cover page (Notice A for the free report,
// Notice B for the paid one - see notices.ts) prepended, then every page
// (cover included) stamped with the caller's name and license number (if
// any); anything else (a CSV today) ships zipped together with the other
// files in its storage folder (e.g. the Excel edition, see siblingFiles)
// and a LICENSE.txt carrying Notice C, since there's no per-page footer to
// stamp onto tabular data without corrupting it for whatever reads it
// next. Access itself is enforced by the storage.objects RLS policy (see
// schema.sql) - the download below runs as the caller via their
// forwarded JWT, so it simply fails for anyone without a matching
// purchases row; this function never checks ownership itself.
//
// The source PDF (Word-exported) already carries its own generic footer
// line on every body page - a placeholder meant for the openly-shared
// copy ("free download ... share unchanged ... no commercial use"),
// wrong once the file is personalized to one named licensee. It's baked
// into the file, not a layer we can strip, so the stamping loop below
// paints over it with the page's own background color before the real
// stamp goes down in its place. See SOURCE_FOOTER_COVER below for where
// that band was measured.
//
// The bilateral remittance matrix is the exception: it has no file in
// Storage. It lives in the matrix_corridors table, and each license says
// which part of it the license covers (license_matrix_scopes, see
// schema.sql). For that slug, matrixDownload() below asks the database
// (matrix_export_for_caller, which checks the caller's seat) for just
// that part as a CSV and zips it with LICENSE.txt and metadata.json.
// Nothing is saved; every download is built fresh.
//
// Before either of those: a license agreed outside the site can come with
// its own files for a product (license_files, see schema.sql), e.g. a
// custom extract prepared by hand with its own license notice. When the
// caller's seat is on such a license, licenseFilesDownload() zips exactly
// those files instead. They're read with the service role, since no
// storage policy opens them to users - but only after the database
// (license_files_for_caller) has checked the seat.
//
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'npm:pdf-lib@1.17.1'
import JSZip from 'npm:jszip@3.10.1'
import { databaseNotice, NoticeDoc, noticeToPlainText, openAccessNotice, proNotice } from './notices.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// US Letter, with a roomy margin - the notices are long enough that this
// still usually takes two pages, but should never need more than a few.
const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792
const MARGIN = 54
const TITLE_SIZE = 16
const HEADING_SIZE = 10.5
const BODY_SIZE = 9.5
const LINE_HEIGHT = 13

// Ratha Global's brand palette (see --color-* in src/App.vue), as 0-1 RGB
// for pdf-lib rather than CSS hex, so the cover page reads as part of the
// same site rather than a generic legal insert.
const COLOR_INK = rgb(23 / 255, 33 / 255, 31 / 255)
const COLOR_INDIGO = rgb(36 / 255, 59 / 255, 83 / 255)
const COLOR_TERRACOTTA = rgb(184 / 255, 92 / 255, 69 / 255)
const COLOR_MOSS = rgb(102 / 255, 115 / 255, 90 / 255)
const COLOR_BADGE_BG = rgb(238 / 255, 227 / 255, 217 / 255)
// The source PDF's own page-background fill - sampled directly from its
// content stream (`0.969 0.957 0.925 rg`, consistent on every page, cover
// included), not the site's --color-paper (#f3efe6, src/App.vue). The two
// are close but not identical - Word's export background is a touch
// lighter/warmer - and the difference is visible as an off-color patch if
// you paint over the baked-in footer with the CSS value instead of this
// one. Re-sample this if a future edition's export pipeline changes it
// (e.g. `python3 -c "import pikepdf; ..."` to dump a page's content
// stream and find the fill right before the footer's BT/ET block).
const COLOR_PAPER = rgb(0.969, 0.957, 0.925)

// Measured against the Dec 2026 Open Access final PDF (every body page,
// pdftotext -bbox): the generic footer text runs x 54-525, y 35.8-47.0pt
// from the bottom. This band is deliberately wider/taller than that and
// stops short of the page number (which sits further right, ~x 553+) so
// the number - which the report's own table of contents and
// cross-references point to - survives untouched. Re-measure this if a
// future edition's export pipeline changes the page template.
const SOURCE_FOOTER_COVER = { x: 40, y: 30, width: 500, height: 22 }

const MATRIX_SLUG = 'bilateral-remittance-matrix'

// Pay-first checkout (see create-checkout-session): the same two values as
// checkout-status. The app_metadata key stripe-webhook sets on an account
// a guest payment created, and how long after the payment the Checkout
// Session id alone still gets the download.
const CREATED_BY_CHECKOUT = 'created_by_checkout'
const GUEST_DOWNLOAD_HOURS = 24

// Who a guest's download is stamped for: someone who paid without signing
// in, on the thank-you page, with only the Checkout Session id from
// Stripe's return URL. null unless all of this holds: that payment bought
// this product, less than GUEST_DOWNLOAD_HOURS ago, the account the
// purchase is on was created by that same payment, and nobody has signed
// in to that account yet. So the id gets exactly the file its holder paid
// for, stamped with the name they gave Stripe (nobody can have changed
// the profile since), and never anything from an account that existed
// before (its owner signs in instead). After the window, or once the
// account has been signed in to, the buyer signs in too.
async function guestLicense(
  checkoutSessionId: string,
  productId: string,
): Promise<{ licensee: string; email: string | null; licenseNumber: string | null } | null> {
  const admin = createClient(supabaseUrl, supabaseServiceRoleKey)
  const { data: purchase } = await admin
    .from('purchases')
    .select('user_id, license_number, purchased_at')
    .eq('stripe_checkout_session_id', checkoutSessionId)
    .eq('product_id', productId)
    .maybeSingle()
  if (!purchase?.user_id) return null
  if (Date.now() - Date.parse(purchase.purchased_at) >= GUEST_DOWNLOAD_HOURS * 3_600_000) return null

  const { data: userData } = await admin.auth.admin.getUserById(purchase.user_id)
  const user = userData?.user
  if (!user || user.app_metadata?.[CREATED_BY_CHECKOUT] !== checkoutSessionId) return null
  if (user.last_sign_in_at) return null

  const { data: profile } = await admin
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .maybeSingle()
  return {
    licensee: profile?.full_name?.trim() || user.email || 'Licensed user',
    email: user.email ?? null,
    licenseNumber: purchase.license_number ?? null,
  }
}

// Sent as application/octet-stream, not application/zip: supabase-js's
// functions.invoke (2.119.0) only returns a Blob for octet-stream and
// PDF responses and reads anything else as text, which corrupts a zip's
// bytes. OwnedProductsView names the saved file itself.
function zipResponse(zipBytes: Uint8Array, zipName: string) {
  // Same ArrayBuffer-vs-SharedArrayBuffer gotcha as stampedBuffer below.
  const zipBuffer = zipBytes.buffer.slice(
    zipBytes.byteOffset,
    zipBytes.byteOffset + zipBytes.byteLength,
  ) as ArrayBuffer
  return new Response(new Blob([zipBuffer]), {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${zipName}"`,
    },
  })
}

interface MatrixCountry {
  iso3: string
  name: string | null
}

interface MatrixExport {
  licensee: string | null
  license_number: string | null
  dataset: string
  // null means all countries on that side.
  sending: MatrixCountry[] | null
  receiving: MatrixCountry[] | null
  extra_corridors: { sending: string; receiving: string }[]
  years: number[]
  corridor_count: number
  row_count: number
  csv: string
}

interface LicenseFiles {
  license_number: string | null
  licensee: string | null
  files: string[]
}

// Placeholders a license's own files can carry, filled in per download
// in .txt and .csv files and in the text of .xlsx workbooks (sheets,
// headers and footers, properties):
//   {{license_number}}  the downloader's seat number (license_seats'
//                       license_number, e.g. RG-3F9C2A1B-01)
//   {{licensee}}        the license's licensee (licenses.licensee, the
//                       organization the license was agreed with)
//   {{named_user}}      the downloader: their profile's full name, or
//                       their email if it has none
// So the files themselves, a private LICENSE.txt included, never need a
// client's or user's name written into them ahead of time.
const LICENSE_NUMBER_PLACEHOLDER = '{{license_number}}'
const LICENSEE_PLACEHOLDER = '{{licensee}}'
const NAMED_USER_PLACEHOLDER = '{{named_user}}'

function escapeXml(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function replaceAllPlaceholders(text: string, values: Record<string, string>) {
  let out = text
  for (const [placeholder, value] of Object.entries(values)) {
    out = out.replaceAll(placeholder, value)
  }
  return out
}

async function fillPlaceholders(name: string, bytes: Uint8Array, values: Record<string, string>) {
  const placeholders = Object.keys(values)
  const lower = name.toLowerCase()
  if (lower.endsWith('.txt') || lower.endsWith('.csv')) {
    const text = new TextDecoder().decode(bytes)
    if (!placeholders.some((p) => text.includes(p))) return bytes
    return new TextEncoder().encode(replaceAllPlaceholders(text, values))
  }
  if (lower.endsWith('.xlsx')) {
    // Workbook text is XML, so names like "A & B" are escaped going in.
    const xmlValues = Object.fromEntries(
      Object.entries(values).map(([p, v]) => [p, escapeXml(v)]),
    )
    const book = await JSZip.loadAsync(bytes)
    let changed = false
    for (const part of Object.keys(book.files)) {
      if (!part.endsWith('.xml')) continue
      const xml = await book.file(part)!.async('string')
      if (!placeholders.some((p) => xml.includes(p))) continue
      book.file(part, replaceAllPlaceholders(xml, xmlValues))
      changed = true
    }
    return changed ? await book.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }) : bytes
  }
  return bytes
}

// The other files in a non-PDF product's storage folder (e.g.
// country-time-series/ holds the CSV and the Excel edition), read with the
// service role. Only call this once the caller's own read of storage_path
// has succeeded: that read is the access check. A product's folder must
// hold only that product's files. Skips LICENSE.txt (the zip gets the
// standard notice), placeholder objects and subfolders. Never lists the
// bucket root or licenses/ (per-license files, see licenseFilesDownload).
// If listing or a download fails, the zip simply has the main file alone.
async function siblingFiles(storagePath: string): Promise<{ name: string; bytes: Uint8Array }[]> {
  const slash = storagePath.lastIndexOf('/')
  if (slash <= 0) return []
  const folder = storagePath.slice(0, slash)
  const mainName = storagePath.slice(slash + 1)
  if (folder === 'licenses' || folder.startsWith('licenses/')) return []

  const admin = createClient(supabaseUrl, supabaseServiceRoleKey)
  const { data: entries, error } = await admin.storage
    .from('product-files')
    .list(folder, { limit: 100, sortBy: { column: 'name', order: 'asc' } })
  if (error || !entries) {
    console.error('could not list product folder', folder, error)
    return []
  }

  const files: { name: string; bytes: Uint8Array }[] = []
  for (const entry of entries) {
    const name = entry.name
    // Folders come back with a null id; .emptyFolderPlaceholder is what the
    // dashboard writes into a new folder.
    if (!entry.id || name === mainName || name.startsWith('.')) continue
    if (name.toLowerCase() === 'license.txt') continue
    const { data: blob, error: fileError } = await admin.storage
      .from('product-files')
      .download(`${folder}/${name}`)
    if (fileError || !blob) {
      console.error('could not read product file', `${folder}/${name}`, fileError)
      continue
    }
    files.push({ name, bytes: new Uint8Array(await blob.arrayBuffer()) })
  }
  return files
}

// The caller's license's own files for this product, zipped, or null when
// their license has none (the usual case: carry on with the standard
// download). A LICENSE.txt among the files is the license's own notice;
// without one the standard notice is added. Either way the files carry
// the downloader's own seat number, the licensee and the downloader's
// name wherever they hold the placeholders (see fillPlaceholders).
async function licenseFilesDownload(
  supabase: SupabaseClient,
  user: { id: string; email?: string },
  product: { id: string; tier: string | null },
  slug: string,
): Promise<Response | null> {
  const { data, error } = await supabase.rpc('license_files_for_caller', {
    p_product_id: product.id,
  })
  if (error) {
    console.error('license files lookup error', error)
    return jsonResponse({ error: 'Could not prepare this download.' }, 500)
  }
  if (!data) return null
  const licensed = data as LicenseFiles

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, company')
    .eq('id', user.id)
    .maybeSingle()
  const userName = profile?.full_name || user.email || 'Licensed user'
  const placeholders = {
    [LICENSE_NUMBER_PLACEHOLDER]: licensed.license_number ?? 'N/A',
    [LICENSEE_PLACEHOLDER]: licensed.licensee || profile?.company || 'N/A',
    [NAMED_USER_PLACEHOLDER]: userName,
  }

  const admin = createClient(supabaseUrl, supabaseServiceRoleKey)
  const zip = new JSZip()
  let hasNotice = false
  for (const path of licensed.files) {
    const { data: blob, error: fileError } = await admin.storage.from('product-files').download(path)
    if (fileError || !blob) {
      console.error('license file missing', path, fileError)
      return jsonResponse(
        { error: "Your license's files aren't ready yet. Contact contact@rathaglobal.com." },
        503,
      )
    }
    const name = path.split('/').pop()!
    if (name.toLowerCase() === 'license.txt') hasNotice = true
    const bytes = new Uint8Array(await blob.arrayBuffer())
    zip.file(name, await fillPlaceholders(name, bytes, placeholders))
  }
  if (!hasNotice) {
    const organization = licensed.licensee || profile?.company || null
    zip.file(
      'LICENSE.txt',
      noticeToPlainText(
        databaseNotice({
          licensee: organization ? `${userName}, ${organization}` : userName,
          tier: product.tier,
          licenseNumber: licensed.license_number,
          date: new Date(),
        }),
      ),
    )
  }
  const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  const baseName = licensed.license_number ? `${slug}-${licensed.license_number}` : slug
  return zipResponse(zipBytes, `${baseName}.zip`)
}

// Builds the caller's licensed part of the matrix. The database does the
// seat check and the filtering (matrix_export_for_caller returns null
// when the caller has no matrix license), so this only packages it.
// Logs how long the query and the zip took, for the function logs.
async function matrixDownload(
  supabase: SupabaseClient,
  user: { id: string; email?: string },
  product: { id: string; tier: string | null },
) {
  const started = performance.now()
  const [{ data: exported, error: exportError }, { data: profile }] = await Promise.all([
    supabase.rpc('matrix_export_for_caller', { p_product_id: product.id }),
    supabase.from('profiles').select('full_name, company').eq('id', user.id).maybeSingle(),
  ])
  const queried = performance.now()
  if (exportError) {
    console.error('matrix export error', exportError)
    return jsonResponse({ error: 'Could not prepare this download.' }, 500)
  }
  if (!exported) {
    // Same answer as a Storage file the caller can't read, when they don't
    // own the matrix at all; the "not set up" message is for owners whose
    // license has no usable scope.
    const { data: owned } = await supabase
      .from('purchases')
      .select('id')
      .eq('user_id', user.id)
      .eq('product_id', product.id)
      .maybeSingle()
    if (!owned) {
      return jsonResponse({ error: "You don't have access to this product." }, 403)
    }
    return jsonResponse(
      { error: "Your license for this dataset isn't set up yet. Contact contact@rathaglobal.com." },
      403,
    )
  }
  const matrix = exported as MatrixExport

  const userName = profile?.full_name || user.email || 'Licensed user'
  const organization = matrix.licensee || profile?.company || null
  const licensee = organization ? `${userName}, ${organization}` : userName
  const licenseNumber = matrix.license_number
  const now = new Date()
  const baseName = `bilateral-remittance-matrix-${matrix.dataset}${licenseNumber ? `-${licenseNumber}` : ''}`

  const metadata = {
    product: 'Bilateral remittances matrix',
    licensee: organization,
    license_number: licenseNumber,
    downloaded_by: { name: profile?.full_name ?? null, email: user.email ?? null },
    dataset: matrix.dataset,
    years: matrix.years,
    coverage: {
      sending: matrix.sending ?? 'all',
      receiving: matrix.receiving ?? 'all',
      extra_corridors: matrix.extra_corridors,
    },
    corridor_count: matrix.corridor_count,
    row_count: matrix.row_count,
    generated_at: now.toISOString(),
    columns: {
      year: 'Year of the estimate',
      sending_iso3: 'Country the remittances are sent from (ISO 3166-1 alpha-3)',
      sending_country: 'Name of the sending country',
      receiving_iso3: 'Country the remittances are sent to (ISO 3166-1 alpha-3)',
      receiving_country: 'Name of the receiving country',
      remittances_usd_millions: 'Estimated remittances, US$ millions',
    },
  }

  // The notice itself is counsel's text and stays as it is; what this
  // license covers goes in a short section after it.
  const describeSide = (side: MatrixCountry[] | null) =>
    side === null
      ? 'All countries'
      : side.length === 0
        ? 'None'
        : side.map((c) => (c.name ? `${c.name} (${c.iso3})` : c.iso3)).join(', ')
  const coverageLines = [
    'LICENSED COVERAGE',
    '-----------------',
    `Dataset: ${matrix.dataset}`,
    `Years: ${matrix.years.length ? matrix.years.join(', ') : 'None'}`,
    `Sending countries: ${describeSide(matrix.sending)}`,
    `Receiving countries: ${describeSide(matrix.receiving)}`,
    ...(matrix.extra_corridors.length
      ? [`Additional corridors: ${matrix.extra_corridors.map((c) => `${c.sending} to ${c.receiving}`).join(', ')}`]
      : []),
    `Corridors in this file: ${matrix.corridor_count}`,
    '',
  ]

  const zip = new JSZip()
  zip.file(`${baseName}.csv`, matrix.csv)
  zip.file(
    'LICENSE.txt',
    noticeToPlainText(databaseNotice({ licensee, tier: product.tier, licenseNumber, date: now })) +
      '\n' +
      coverageLines.join('\n'),
  )
  zip.file('metadata.json', JSON.stringify(metadata, null, 2) + '\n')
  const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  const zipped = performance.now()

  console.log(
    `matrix download: ${matrix.row_count} rows, query ${Math.round(queried - started)} ms, ` +
      `zip ${Math.round(zipped - queried)} ms, ${zipBytes.byteLength} bytes`,
  )
  return zipResponse(zipBytes, `${baseName}.zip`)
}

// The cover page and the footer are drawn in pdf-lib's standard fonts,
// which only have the Windows-1252 characters: asked to draw anything else
// (Paweł, Şebnem, a name in Cyrillic or Chinese) pdf-lib throws, and the
// whole download fails. So a name is made printable first: a letter the
// font lacks is replaced by its plain form when it has one (ł -> l,
// ş -> s), and dropped otherwise. What that leaves can be nothing at all,
// which is for the caller to notice (see printedLicensee below).
const PLAIN_LETTERS: Record<string, string> = {
  ł: 'l',
  Ł: 'L',
  đ: 'd',
  Đ: 'D',
  ı: 'i',
  ħ: 'h',
  Ħ: 'H',
  ŧ: 't',
  Ŧ: 'T',
}

function printable(text: string, font: PDFFont) {
  const fits = (s: string) => {
    try {
      font.encodeText(s)
      return true
    } catch {
      return false
    }
  }
  let out = ''
  for (const ch of text.normalize('NFC')) {
    if (fits(ch)) {
      out += ch
      continue
    }
    const plain = PLAIN_LETTERS[ch] ?? ch.normalize('NFD').replace(/\p{M}/gu, '')
    if (plain && [...plain].every(fits)) out += plain
  }
  return out.replace(/\s+/g, ' ').trim()
}

function fitSize(text: string, font: PDFFont, maxWidth: number, startSize: number, minSize = 6) {
  let size = startSize
  while (size > minSize && font.widthOfTextAtSize(text, size) > maxWidth) {
    size -= 0.5
  }
  return size
}

function wrapToWidth(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (current && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines
}

// Prepends as many pages as the notice needs, each page the size above:
// a title with an accent rule, the copyright/contact line, a highlighted
// "Licensed to" badge when the notice has one, then each section with a
// bold heading before its body. Inserted at an always-increasing index,
// so each new cover page lands right after the previous one and before
// whatever was originally page 0. Returns how many cover pages it added,
// so the caller can foot each one with "Page x of y" alongside the
// license stamp (see the stamping loop below) instead of this function
// drawing a page-number line of its own that the stamp would then land
// on top of.
async function prependCoverPages(pdfDoc: PDFDocument, doc: NoticeDoc): Promise<number> {
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold)
  const maxWidth = PAGE_WIDTH - MARGIN * 2

  let pageIndex = 0
  let page: PDFPage = pdfDoc.insertPage(pageIndex, [PAGE_WIDTH, PAGE_HEIGHT])
  let y = PAGE_HEIGHT - MARGIN

  function ensureSpace(height: number) {
    if (y - height < MARGIN) {
      pageIndex += 1
      page = pdfDoc.insertPage(pageIndex, [PAGE_WIDTH, PAGE_HEIGHT])
      y = PAGE_HEIGHT - MARGIN
    }
  }

  function drawParagraph(text: string, font: PDFFont, size: number, color: ReturnType<typeof rgb>) {
    for (const line of wrapToWidth(text, font, size, maxWidth)) {
      ensureSpace(LINE_HEIGHT)
      page.drawText(line, { x: MARGIN, y, size, font, color })
      y -= LINE_HEIGHT
    }
  }

  // Title + accent rule, matching the site's own h2 underline treatment.
  ensureSpace(TITLE_SIZE)
  page.drawText(doc.title, { x: MARGIN, y, size: TITLE_SIZE, font: serifBold, color: COLOR_INDIGO })
  y -= TITLE_SIZE + 8
  ensureSpace(4)
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: MARGIN + 54, y },
    thickness: 2,
    color: COLOR_TERRACOTTA,
  })
  y -= 16

  drawParagraph(doc.meta, regular, 8, COLOR_MOSS)
  y -= 8

  if (doc.badge) {
    const padding = 8
    const badgeLineHeight = 13
    const lines = wrapToWidth(doc.badge, bold, 9.5, maxWidth - padding * 2)
    const blockHeight = lines.length * badgeLineHeight + padding * 2
    ensureSpace(blockHeight + 10)
    page.drawRectangle({ x: MARGIN, y: y - blockHeight, width: maxWidth, height: blockHeight, color: COLOR_BADGE_BG })
    let textY = y - padding - 8
    for (const line of lines) {
      page.drawText(line, { x: MARGIN + padding, y: textY, size: 9.5, font: bold, color: COLOR_INK })
      textY -= badgeLineHeight
    }
    y -= blockHeight + 14
  }

  for (const section of doc.sections) {
    if (section.heading) {
      y -= 4
      ensureSpace(HEADING_SIZE)
      page.drawText(section.heading, { x: MARGIN, y, size: HEADING_SIZE, font: bold, color: COLOR_INDIGO })
      y -= HEADING_SIZE + 6
    }
    drawParagraph(section.body, regular, BODY_SIZE, COLOR_INK)
    y -= 10
  }

  return pageIndex + 1
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }

    // Scoped to the caller's own JWT - every query and storage download
    // below runs as this user, so RLS (not this function) decides what
    // they can actually read, same as create-checkout-session did.
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    // null = not signed in. That's only ever served on the strength of a
    // Checkout Session id (guestLicense above).
    const { data: userData } = await supabase.auth.getUser()
    const user = userData?.user ?? null

    const { slug, checkout_session_id: checkoutSessionId } = await req.json()
    if (!user && (typeof checkoutSessionId !== 'string' || !checkoutSessionId.startsWith('cs_'))) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }
    if (typeof slug !== 'string' || !slug) {
      return jsonResponse({ error: 'Missing slug.' }, 400)
    }

    const { data: product, error: productError } = await supabase
      .from('products')
      .select('id, storage_path, tier')
      .eq('slug', slug)
      .maybeSingle()
    if (productError || !product) {
      return jsonResponse({ error: 'Product not found.' }, 404)
    }
    let guest: Awaited<ReturnType<typeof guestLicense>> = null
    if (user) {
      const ownFiles = await licenseFilesDownload(supabase, user, product, slug)
      if (ownFiles) return ownFiles
      if (slug === MATRIX_SLUG) {
        return await matrixDownload(supabase, user, product)
      }
    } else {
      guest = await guestLicense(checkoutSessionId, product.id)
      if (!guest) {
        return jsonResponse(
          { error: 'Sign in to download this product.', code: 'sign_in_required' },
          401,
        )
      }
    }
    if (!product.storage_path) {
      return jsonResponse({ error: 'Nothing to download for this product.' }, 404)
    }

    // As the caller, so RLS decides - except for a guest, who has no
    // session for RLS to match: guestLicense above was their access check,
    // and the file is read with the service role.
    const reader = user ? supabase : createClient(supabaseUrl, supabaseServiceRoleKey)
    const { data: fileBlob, error: downloadError } = await reader.storage
      .from('product-files')
      .download(product.storage_path)
    if (downloadError || !fileBlob) {
      return jsonResponse({ error: "You don't have access to this product." }, 403)
    }

    const fileName = product.storage_path.split('/').pop() ?? `${slug}.pdf`
    const fileBytes = new Uint8Array(await fileBlob.arrayBuffer())

    let licensee: string
    let licenseNumber: string | null
    if (user) {
      const [{ data: profile }, { data: number }] = await Promise.all([
        supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
        supabase.rpc('license_number_for', { p_user: user.id, p_product_id: product.id }),
      ])
      licensee = profile?.full_name || user.email || 'Licensed user'
      licenseNumber = number ?? null
    } else {
      licensee = guest!.licensee
      licenseNumber = guest!.licenseNumber
    }
    const now = new Date()

    if (!fileName.toLowerCase().endsWith('.pdf')) {
      const zip = new JSZip()
      // Only the seat number here: product folders are shared by every
      // buyer, so they carry no licensee or named-user placeholders.
      const seat = { [LICENSE_NUMBER_PLACEHOLDER]: licenseNumber ?? 'N/A' }
      zip.file(fileName, await fillPlaceholders(fileName, fileBytes, seat))
      // The caller can read storage_path, so they own this product (the
      // download above ran as them, under product_files_select_if_purchased).
      // Only then: add the other files in the same folder, e.g. the Excel
      // edition beside the CSV.
      for (const extra of await siblingFiles(product.storage_path)) {
        zip.file(extra.name, await fillPlaceholders(extra.name, extra.bytes, seat))
      }
      zip.file(
        'LICENSE.txt',
        noticeToPlainText(databaseNotice({ licensee, tier: product.tier, licenseNumber, date: now })),
      )
      const zipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
      const zipName = fileName.replace(/\.[^.]+$/, '') + '.zip'
      return zipResponse(zipBytes, zipName)
    }

    const pdfDoc = await PDFDocument.load(fileBytes)
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica)

    // The name as the PDF's fonts can draw it (see printable above). A name
    // with nothing left - one written wholly in another script - is
    // replaced by the email address, which still identifies the licensee.
    const printedLicensee =
      [licensee, user ? user.email : guest?.email]
        .map((text) => printable(text ?? '', font))
        .find((text) => text.length >= 2) ?? 'Licensed user'
    const stampLine = licenseNumber
      ? `Licensed to ${printedLicensee} - License ${licenseNumber} - Not for redistribution`
      : `Licensed to ${printedLicensee} - Not for redistribution`

    const notice =
      product.tier === 'open'
        ? openAccessNotice()
        : proNotice({ licensee: printedLicensee, tier: product.tier, licenseNumber, date: now })
    const coverPageCount = await prependCoverPages(pdfDoc, notice)

    // Runs over every page, cover pages included - the cover page already
    // states the license in full, but the short footer line is what
    // survives if a page is ever copied or screenshotted on its own.
    // Cover pages (ours, freshly laid out) get "Page x of y" folded into
    // the same line, since nothing else numbers them. Pages from the
    // source file get their baked-in generic footer painted over first
    // (see SOURCE_FOOTER_COVER above), so the personalized line replaces
    // it rather than sitting awkwardly alongside it; the source file's
    // own page number, further right, is left alone.
    const pages = pdfDoc.getPages()
    const footerMaxWidth = PAGE_WIDTH - MARGIN - SOURCE_FOOTER_COVER.x
    pages.forEach((page, index) => {
      const isCoverPage = index < coverPageCount
      const line = isCoverPage ? `Page ${index + 1} of ${coverPageCount} · ${stampLine}` : stampLine

      if (!isCoverPage) {
        page.drawRectangle({
          x: SOURCE_FOOTER_COVER.x,
          y: SOURCE_FOOTER_COVER.y,
          width: SOURCE_FOOTER_COVER.width,
          height: SOURCE_FOOTER_COVER.height,
          color: COLOR_PAPER,
        })
      }

      const size = fitSize(line, font, footerMaxWidth, 8)
      page.drawText(line, {
        x: MARGIN,
        y: isCoverPage ? 24 : 38,
        size,
        font,
        color: rgb(0.45, 0.45, 0.45),
      })
    })
    // Carries the same identification where a quick visual check won't
    // see it (e.g. after a screenshot or print-to-PDF of just the stamped
    // text) - belt-and-suspenders, not a replacement for the visible line.
    pdfDoc.setSubject(stampLine)
    const stampedBytes = await pdfDoc.save()
    // .slice() always returns a plain ArrayBuffer (never SharedArrayBuffer),
    // which is what satisfies BlobPart's type here - pdf-lib's own
    // Uint8Array<ArrayBufferLike> return type doesn't.
    const stampedBuffer = stampedBytes.buffer.slice(
      stampedBytes.byteOffset,
      stampedBytes.byteOffset + stampedBytes.byteLength,
    ) as ArrayBuffer

    return new Response(new Blob([stampedBuffer]), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    })
  } catch (err) {
    console.error('download-product error', err)
    return jsonResponse({ error: 'Could not prepare this download.' }, 500)
  }
})
