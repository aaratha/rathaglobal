// The Open Access report is a plain public file, downloadable by anyone
// (signed in or not) with no per-user watermark - it already carries its
// own generic footer. Paid items still go through the private
// product-files bucket and the download-product Edge Function.
export const OPEN_ACCESS_REPORT_SLUG = 'open-access-report'
export const OPEN_ACCESS_REPORT_PDF = '/documents/global-remittances-report-no1-december-2026.pdf'

// Whether the site offers the free report. Off for now: Publications hides
// its section, jump link and notes. The PDF, its storage file and its
// catalogue row stay as they are, so setting this back to true is all it
// takes to bring it back.
export const SHOW_OPEN_ACCESS = false
