import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from './supabase'

// The download-product Edge Function's own message (e.g. "Your license's
// files aren't ready yet"), when it sent one with an error status.
export class DownloadError extends Error {}

// Fetches a paid product's file through the download-product Edge Function
// (which checks ownership via RLS and stamps the buyer's name/license onto
// it) and saves it.
//
// Saved through a temporary <a download> rather than window.open(): the
// stamping can take several seconds, and by then most browsers no longer
// treat the click as user-initiated, so a new tab would be blocked as a
// pop-up. A download link click isn't subject to that.
//
// The function names the file in Content-Disposition, but the browser
// can't read that header across origins, so the name is worked out here:
// a PDF keeps its stored file name; anything else comes back as a zip
// (the file plus LICENSE.txt), named after the product and, for a seat
// holder, their license number - the same name the function uses.
//
// checkoutSessionId is for someone who paid without signing in, on the
// thank-you page: the function takes Stripe's Checkout Session id as proof
// of that purchase, for a day (see guestLicense in download-product).
export async function downloadProductFile(
  slug: string,
  storagePath: string | null,
  licenseNumber?: string | null,
  checkoutSessionId?: string | null,
) {
  const { data, error } = await supabase.functions.invoke('download-product', {
    body: checkoutSessionId ? { slug, checkout_session_id: checkoutSessionId } : { slug },
  })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null)
      if (body && typeof body.error === 'string') throw new DownloadError(body.error)
    }
    throw error
  }
  if (!data) throw new Error('No file returned')

  const blob = data instanceof Blob ? data : new Blob([data])
  const storedName = storagePath?.split('/').pop() || `${slug}.pdf`
  const savedName =
    blob.type === 'application/pdf'
      ? storedName
      : `${slug}${licenseNumber ? `-${licenseNumber}` : ''}.zip`

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = savedName
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoked on a delay - some browsers start reading the blob only after
  // the click handler returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
