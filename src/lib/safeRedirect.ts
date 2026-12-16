import type { LocationQueryValue } from 'vue-router'

// The ?redirect= value on /login, /signup and /complete-profile is
// user-controlled (it's just part of the URL), and it ends up as the
// magic-link/OAuth return address. Only same-site paths are accepted:
// "https://elsewhere.com" or "//elsewhere.com" (which a browser treats as
// another site) fall back to the page's default instead.
export function safeRedirect(
  value: LocationQueryValue | LocationQueryValue[] | undefined,
  fallback: string,
): string {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value
}
