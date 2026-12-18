import { computed } from 'vue'
import { useRoute } from 'vue-router'

// The query for a "Log in" link that sends the visitor back to where they
// were. Used by the masthead's LOG IN link (frontmatter-bar.vue) and the
// mobile menu's (navbar.vue). Without it, using one of these instead of a
// page's own inline "Log in" link would silently drop whatever redirect that
// inline link was already carrying (see LoginView.vue et al). Forwards an
// existing ?redirect= as is rather than wrapping it (so a link on the login
// page itself, mid product->login->signup round trip, doesn't nest
// redirects); otherwise sends the user back to the page they're already on,
// unless that page is itself one of the auth pages, which would be a
// pointless self-loop.
const AUTH_PATHS = ['/login', '/signup', '/complete-profile']

export function useLoginLink() {
  const route = useRoute()
  return computed(() => {
    if (typeof route.query.redirect === 'string') return { redirect: route.query.redirect }
    if (AUTH_PATHS.includes(route.path)) return {}
    return { redirect: route.fullPath }
  })
}
