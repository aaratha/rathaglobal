import { supabase } from './supabase'

// Fetches a paid product's file through the download-product Edge Function
// (which checks ownership via RLS and stamps the buyer's name/license onto
// it) and saves it with the file's own name.
//
// Saved through a temporary <a download> rather than window.open(): the
// stamping can take several seconds, and by then most browsers no longer
// treat the click as user-initiated, so a new tab would be blocked as a
// pop-up. A download link click isn't subject to that.
export async function downloadProductFile(slug: string, storagePath: string) {
  const { data, error } = await supabase.functions.invoke('download-product', {
    body: { slug },
  })
  if (error || !data) throw error ?? new Error('No file returned')

  const blob = data instanceof Blob ? data : new Blob([data])
  const fileName = storagePath.split('/').pop() || `${slug}.pdf`
  // download-product zips anything that isn't a PDF (adding LICENSE.txt).
  const savedName =
    blob.type === 'application/zip' ? fileName.replace(/\.[^.]+$/, '') + '.zip' : fileName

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
