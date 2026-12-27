// Deploy via `supabase functions deploy request-price`.
// Secrets it needs (Edge Functions -> Secrets):
//   RESEND_API_KEY     - an API key for Resend (resend.com), the service
//                        this sends the email through. Its sending domain
//                        must be verified for the From address below.
//   PRICE_REQUEST_TO   - optional; where requests go. Defaults to
//                        contact@rathaglobal.com.
//   PRICE_REQUEST_FROM - optional; the From address. Defaults to
//                        "Ratha Global <noreply@rathaglobal.com>".
// SUPABASE_URL and SUPABASE_ANON_KEY are reserved - the Edge Functions
// runtime injects them automatically and won't let you set them yourself.
//
// The cart's "Request a Price" form (CartView.vue) posts here: the items a
// visitor wants priced and who they are. This sends that to us as one
// email, with the visitor's address as Reply-To, so answering it is an
// ordinary reply. It replaces the mailto: link that opened the visitor's
// own email app, which does nothing for someone who reads their email in
// a browser.
//
// Nothing is stored: the email is the whole record, as it was when the
// visitor sent it themselves. So { ok: true } is only ever returned once
// Resend has accepted the email. On anything else the page keeps the
// visitor's request and offers the mailto: link instead - until
// RESEND_API_KEY is set, that is what every visitor gets.
//
// Open to signed-out visitors (no account is needed to ask for a price),
// so it doesn't check who's calling. Keep JWT verification on when
// deploying: supabase-js sends the public anon key when nobody is signed
// in, which passes it. Item names are looked up here rather than taken
// from the request, and every field is length-capped, so the email can't
// be made to carry arbitrary text beyond the visitor's own note. The
// `website` field is one people never see or fill in; a request with it
// filled is answered as if sent and dropped.
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? ''

const resendApiKey = Deno.env.get('RESEND_API_KEY') ?? ''
const requestTo = Deno.env.get('PRICE_REQUEST_TO') || 'contact@rathaglobal.com'
const requestFrom = Deno.env.get('PRICE_REQUEST_FROM') || 'Ratha Global <noreply@rathaglobal.com>'

// What can be requested without being a catalogue product. The same list
// as src/lib/requestTopics.ts.
const REQUEST_TOPICS: Record<string, string> = {
  subscription: 'Subscription: December 2026 and June 2027 editions',
  'custom-work': 'Custom work',
}

// The same editions as src/lib/tiers.ts.
const EDITION_LABELS: Record<string, string> = {
  '2026-12': 'December 2026',
  '2027-06': 'June 2027 (pre-order)',
}

const MAX_ITEMS = 20

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

// A trimmed single line, or '' if it isn't a string or runs past max.
function line(value: unknown, max: number) {
  if (typeof value !== 'string') return ''
  const text = value.replace(/\s+/g, ' ').trim()
  return text.length > max ? '' : text
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const body = await req.json()

    // Filled in only by automated submissions (see the header comment).
    if (typeof body.website === 'string' && body.website.trim()) {
      return jsonResponse({ ok: true })
    }

    const name = line(body.name, 200)
    const email = line(body.email, 320)
    const organization = line(body.organization, 200)
    const country = line(body.country, 100)
    const notes =
      typeof body.notes === 'string' && body.notes.length <= 4000 ? body.notes.trim() : ''
    const users =
      Number.isInteger(body.users) && body.users >= 1 && body.users <= 10 ? body.users : null
    if (!name || !organization || !country || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
      return jsonResponse(
        { error: 'Please fill in your name, email, organization and country.' },
        400,
      )
    }

    const requested: { slug: string; editions: string[] }[] = (
      Array.isArray(body.items) ? body.items : []
    )
      .slice(0, MAX_ITEMS)
      .filter((item: unknown) => typeof (item as { slug?: unknown })?.slug === 'string')
      .map((item: { slug: string; editions?: unknown }) => ({
        slug: item.slug,
        editions: Array.isArray(item.editions)
          ? item.editions.filter((e): e is string => typeof e === 'string' && e in EDITION_LABELS)
          : [],
      }))

    // products is readable by everyone (schema.sql: products_select_all),
    // so the anon key is all this lookup needs.
    const supabase = createClient(supabaseUrl, supabaseAnonKey)
    const productSlugs = requested
      .map((item) => item.slug)
      .filter((slug) => !(slug in REQUEST_TOPICS))
    const names = new Map<string, string>(Object.entries(REQUEST_TOPICS))
    if (productSlugs.length) {
      const { data: products, error: productsError } = await supabase
        .from('products')
        .select('slug, name')
        .eq('listed', true)
        .in('slug', productSlugs)
      if (productsError) throw productsError
      for (const product of products ?? []) names.set(product.slug, product.name)
    }

    const itemLines = requested
      .filter((item) => names.has(item.slug))
      .map((item) => {
        const editions = item.editions.map((id) => EDITION_LABELS[id]).join(' and ')
        return editions ? `- ${names.get(item.slug)} (${editions})` : `- ${names.get(item.slug)}`
      })
    if (itemLines.length === 0) {
      return jsonResponse({ error: 'Nothing to request.' }, 400)
    }

    if (!resendApiKey) {
      console.error('request-price: RESEND_API_KEY is not set, so the request was not sent')
      return jsonResponse({ error: 'Requests cannot be sent from the site yet.' }, 503)
    }

    const text = [
      'A price request from rathaglobal.com:',
      '',
      ...itemLines,
      '',
      `Name: ${name}`,
      `Email: ${email}`,
      `Organization: ${organization}`,
      `Country: ${country}`,
      ...(users ? [`Named users: ${users}`] : []),
      ...(notes ? ['', notes] : []),
      '',
      'Reply to this email to answer them.',
    ].join('\n')

    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: requestFrom,
        to: [requestTo],
        reply_to: email,
        subject: `Price request: ${name}, ${organization}`.slice(0, 200),
        text,
      }),
    })
    if (!sent.ok) {
      console.error('request-price: email not accepted', sent.status, await sent.text())
      return jsonResponse({ error: 'Could not send the request.' }, 502)
    }

    return jsonResponse({ ok: true })
  } catch (err) {
    console.error('request-price error', err)
    return jsonResponse({ error: 'Could not send the request.' }, 500)
  }
})
