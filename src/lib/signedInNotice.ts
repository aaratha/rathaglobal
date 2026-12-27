import { ref } from 'vue'

// "You're now signed in", shown once by components/signed-in-notice.vue
// right after a sign-in link is used (views/AuthConfirmView.vue). Kept in
// memory, not storage: it belongs to that one sign-in, and a reload or a
// later visit doesn't bring it back.
export const signedInNotice = ref<{ email: string | null } | null>(null)

export function announceSignIn(email: string | null) {
  signedInNotice.value = { email }
}
