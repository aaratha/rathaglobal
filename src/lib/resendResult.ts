import type { ResendResult } from '../components/resend-link.vue'

// Supabase's "too soon" answer to a second sign-in email ("For security
// purposes, you can only request this after 42 seconds."), turned into a
// wait for the Resend Link button.
export async function resendResult(send: () => Promise<unknown>): Promise<ResendResult> {
  try {
    await send()
    return { ok: true }
  } catch (e) {
    const message = e instanceof Error ? e.message : ''
    const seconds = /after (\d+) seconds?/i.exec(message)
    if (seconds) return { ok: false, retryIn: Number(seconds[1]) }
    if (/rate limit|too many/i.test(message)) return { ok: false, retryIn: 60 }
    return { ok: false, message: message || undefined }
  }
}
