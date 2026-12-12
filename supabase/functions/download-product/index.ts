// Deploy via the Supabase Dashboard: Edge Functions -> Deploy a new function
// -> name it "download-product" -> paste this folder's contents, or
// `supabase functions deploy download-product`.
//
// Streams a product's file back to the signed-in caller, identified
// either way: a PDF gets a cover page (Notice A for the free report,
// Notice B for the paid one - see notices.ts) prepended, then every page
// (cover included) stamped with the caller's name and license number (if
// any); anything else (a CSV today) ships zipped together with a
// LICENSE.txt carrying Notice C, since there's no per-page footer to
// stamp onto tabular data without corrupting it for whatever reads it
// next. Access itself is enforced by the storage.objects RLS policy (see
// schema.sql) - the download below runs as the caller via their
// forwarded JWT, so it simply fails for anyone without a matching
// purchases row; this function never checks ownership itself.
//
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'npm:pdf-lib@1.17.1'
import JSZip from 'npm:jszip@3.10.1'
import { databaseNotice, OPEN_ACCESS_NOTICE, proNotice } from './notices.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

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
const BODY_SIZE = 9
const LINE_HEIGHT = 12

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

// Prepends as many pages as the notice text needs, each page the size
// above - paragraphs (split on blank lines) wrap and flow across pages
// automatically. Inserted at an always-increasing index, so each new
// cover page lands right after the previous one and before whatever was
// originally page 0.
async function prependCoverPages(pdfDoc: PDFDocument, noticeText: string) {
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const maxWidth = PAGE_WIDTH - MARGIN * 2

  let pageIndex = 0
  let page: PDFPage = pdfDoc.insertPage(pageIndex, [PAGE_WIDTH, PAGE_HEIGHT])
  let y = PAGE_HEIGHT - MARGIN

  function ensureSpace() {
    if (y - LINE_HEIGHT < MARGIN) {
      pageIndex += 1
      page = pdfDoc.insertPage(pageIndex, [PAGE_WIDTH, PAGE_HEIGHT])
      y = PAGE_HEIGHT - MARGIN
    }
  }

  const paragraphs = noticeText.split(/\n\n+/)
  for (const paragraph of paragraphs) {
    for (const line of wrapToWidth(paragraph, font, BODY_SIZE, maxWidth)) {
      ensureSpace()
      page.drawText(line, { x: MARGIN, y, size: BODY_SIZE, font, color: rgb(0.15, 0.15, 0.15) })
      y -= LINE_HEIGHT
    }
    y -= LINE_HEIGHT * 0.5
  }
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

    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) {
      return jsonResponse({ error: 'Not signed in.' }, 401)
    }
    const user = userData.user

    const { slug } = await req.json()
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
    if (!product.storage_path) {
      return jsonResponse({ error: 'Nothing to download for this product.' }, 404)
    }

    const { data: fileBlob, error: downloadError } = await supabase.storage
      .from('product-files')
      .download(product.storage_path)
    if (downloadError || !fileBlob) {
      return jsonResponse({ error: "You don't have access to this product." }, 403)
    }

    const fileName = product.storage_path.split('/').pop() ?? `${slug}.pdf`
    const fileBytes = new Uint8Array(await fileBlob.arrayBuffer())

    const [{ data: profile }, { data: licenseNumber }] = await Promise.all([
      supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle(),
      supabase.rpc('license_number_for', { p_user: user.id, p_product_id: product.id }),
    ])

    const licensee = profile?.full_name || user.email || 'Licensed user'
    const now = new Date()
    const stampLine = licenseNumber
      ? `Licensed to ${licensee} - License ${licenseNumber} - Not for redistribution`
      : `Licensed to ${licensee} - Not for redistribution`

    if (!fileName.toLowerCase().endsWith('.pdf')) {
      const zip = new JSZip()
      zip.file(fileName, fileBytes)
      zip.file(
        'LICENSE.txt',
        databaseNotice({ licensee, tier: product.tier, licenseNumber, date: now }),
      )
      const zipBytes = await zip.generateAsync({ type: 'uint8array' })
      const zipName = fileName.replace(/\.[^.]+$/, '') + '.zip'
      // Same ArrayBuffer-vs-SharedArrayBuffer gotcha as stampedBuffer below.
      const zipBuffer = zipBytes.buffer.slice(
        zipBytes.byteOffset,
        zipBytes.byteOffset + zipBytes.byteLength,
      ) as ArrayBuffer

      return new Response(new Blob([zipBuffer]), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${zipName}"`,
        },
      })
    }

    const pdfDoc = await PDFDocument.load(fileBytes)

    const noticeText =
      product.tier === 'open'
        ? OPEN_ACCESS_NOTICE
        : proNotice({ licensee, tier: product.tier, licenseNumber, date: now })
    await prependCoverPages(pdfDoc, noticeText)

    // Runs over every page, cover pages included - the cover page already
    // states the license in full, but the short footer line is what
    // survives if a page is ever copied or screenshotted on its own.
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica)
    for (const page of pdfDoc.getPages()) {
      page.drawText(stampLine, {
        x: 24,
        y: 24,
        size: 8,
        font,
        color: rgb(0.45, 0.45, 0.45),
      })
    }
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
