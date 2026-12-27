import { createRouter, createWebHistory } from 'vue-router'
import { setMeta } from '../composables/useMeta'
import { useAuth } from '../composables/useAuth'
// Imported eagerly (not lazy `() => import(...)`) - these three are the
// highest-traffic, most stylistically complex pages (hero/vine graphics,
// pricing tables, the program table), where the gap between the masthead
// rendering and the route's own JS+CSS chunk arriving reads as a visible
// pop-in. Bundled into the main chunk instead, at the cost of a slightly
// larger initial download.
import HomeView from '../views/HomeView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    description?: string
    noindex?: boolean
    requiresAuth?: boolean
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      component: HomeView,
      meta: {
        title: 'Ratha Global | Remittances & Development Finance Advisory',
        description:
          'Ratha Global provides advisory and analytical services on remittances, cross-border payments, diaspora bonds, sovereign ratings, structured finance, and investment risk guarantees.',
      },
    },
    {
      path: '/notes',
      component: () => import('../views/BlogIndex.vue'),
      meta: {
        title: 'Notes | Ratha Global',
        description:
          'Insights, commentary, and perspectives on remittances, diaspora finance, sovereign ratings, and global development from Ratha Global.',
      },
    },
    // Notes used to live at /blog; keep old links and bookmarks working.
    {
      path: '/blog',
      redirect: '/notes',
    },
    {
      path: '/media',
      component: () => import('../views/PressView.vue'),
      meta: {
        title: 'Media | Ratha Global',
        description:
          'Press releases from Ratha Global, together with interviews and commentary by Dilip Ratha on remittances, migration, and development finance, including BBC World Service, Bloomberg, and The Daily Star.',
      },
    },
    {
      // The page was /press; old links keep working.
      path: '/press',
      redirect: '/media',
    },
    {
      // Subscribe's content moved to Publications; old links (press
      // releases, /subscribe#download) keep working.
      path: '/subscribe',
      // #download pointed at the free Open Access report's download, which
      // Publications no longer offers: it lands on the product list.
      redirect: (to) => ({
        path: '/publications',
        hash: to.hash === '#download' ? '#products' : '',
      }),
    },
    {
      path: '/launch-event/recording',
      component: () => import('../views/LaunchEventRecordingView.vue'),
      meta: {
        title: 'Watch the Launch Event | Ratha Global',
        description:
          'Recording of the December 16, 2026 launch of the Global Remittances Report, Remittances and Diaspora Finance in a Fractured World.',
      },
    },
    {
      path: '/privacy',
      component: () => import('../views/PrivacyPolicyView.vue'),
      meta: {
        title: 'Privacy Notice | Ratha Global',
        description: 'How Ratha Global collects, uses, and protects your information.',
      },
    },
    {
      path: '/terms',
      component: () => import('../views/TermsOfServiceView.vue'),
      meta: {
        title: 'Terms of Service | Ratha Global',
        description: 'The terms that govern your use of rathaglobal.com and your account.',
      },
    },
    {
      path: '/invite/:token',
      component: () => import('../views/InviteClaimView.vue'),
      meta: {
        title: 'Claim your access | Ratha Global',
        description: 'Claim your seat on a Ratha Global license.',
        noindex: true,
      },
    },
    {
      path: '/notes/:slug',
      component: () => import('../views/BlogPost.vue'),
    },
    {
      path: '/blog/:slug',
      redirect: (to) => ({ path: `/notes/${to.params.slug}` }),
    },
    {
      path: '/solutions/:slug',
      component: () => import('../views/SolutionView.vue'),
    },
    // Public: anyone can browse the product list, see the price of what's
    // sold online and request a price for the rest. Buying asks for an
    // account; /publications/:slug stays behind one.
    // Was /products - redirects below keep old links working.
    {
      path: '/publications',
      component: () => import('../views/PublicationsView.vue'),
      meta: {
        title: 'Publications | Ratha Global',
        description: 'Reports and data products from Ratha Global.',
        noindex: true,
      },
    },
    {
      path: '/publications/:slug',
      component: () => import('../views/PublicationDetailView.vue'),
      meta: {
        noindex: true,
        requiresAuth: true,
      },
    },
    // Public: anyone can fill a cart and request access; checking out the
    // Buy now part asks them to sign in (CartView).
    {
      path: '/cart',
      component: () => import('../views/CartView.vue'),
      meta: {
        title: 'Your cart | Ratha Global',
        description: 'Reports and data you have picked from Ratha Global.',
        noindex: true,
      },
    },
    {
      path: '/products',
      redirect: '/publications',
    },
    {
      path: '/products/:slug',
      redirect: (to) => ({ path: `/publications/${to.params.slug}` }),
    },
    // Stripe's success_url (see create-checkout-session). Not behind
    // requiresAuth: someone who paid without signing in (pay-first
    // checkout) lands here with no session at all. The page itself asks a
    // buyer who does have an account, and whose session lapsed while
    // paying, to log in and come straight back, session_id intact.
    {
      path: '/checkout/success',
      component: () => import('../views/CheckoutSuccessView.vue'),
      meta: {
        title: 'Thank you for your purchase | Ratha Global',
        description: 'Your Ratha Global purchase is confirmed.',
        noindex: true,
      },
    },
    {
      path: '/login',
      component: () => import('../views/LoginView.vue'),
      meta: {
        title: 'Log in | Ratha Global',
        description: 'Log in to your Ratha Global account.',
        noindex: true,
      },
    },
    {
      path: '/signup',
      component: () => import('../views/SignupView.vue'),
      meta: {
        title: 'Create an account | Ratha Global',
        description: 'Create a Ratha Global account to purchase and access reports and data.',
        noindex: true,
      },
    },
    // Where the router guard below sends a signed-in user who hasn't
    // supplied everything the signup form or their OAuth provider didn't
    // already - excluded from that same check (see the guard) so it's
    // actually reachable.
    {
      path: '/complete-profile',
      component: () => import('../views/CompleteProfileView.vue'),
      meta: {
        title: 'Complete your profile | Ratha Global',
        description: 'A few more details before you can access reports and data.',
        noindex: true,
        requiresAuth: true,
      },
    },
    {
      path: '/account',
      component: () => import('../views/AccountView.vue'),
      meta: {
        title: 'Account | Ratha Global',
        description: 'Manage your Ratha Global account.',
        noindex: true,
        requiresAuth: true,
      },
    },
    {
      path: '/account/purchases',
      component: () => import('../views/PurchaseHistoryView.vue'),
      meta: {
        title: 'Purchase History | Ratha Global',
        description: 'Your Ratha Global purchase history.',
        noindex: true,
        requiresAuth: true,
      },
    },
    {
      path: '/account/owned',
      component: () => import('../views/OwnedProductsView.vue'),
      meta: {
        title: 'Your Products | Ratha Global',
        description: 'Reports and data you own, ready to access.',
        noindex: true,
        requiresAuth: true,
      },
    },
    // The free Open Access report's PDF has been withdrawn. Links to the
    // file (old emails, other sites) land on the Pro report instead: with
    // the file gone the host serves the app for this path (404.html, see
    // deploy.yml), and this sends it on.
    {
      path: '/documents/global-remittances-report-no1-december-2026.pdf',
      redirect: { path: '/publications', hash: '#grr-report' },
    },
    {
      path: '/:pathMatch(.*)*',
      component: () => import('../views/NotFound.vue'),
      meta: {
        title: '404 - Page Not Found | Ratha Global',
        description: "The page you're looking for doesn't exist or may have been moved.",
        noindex: true,
      },
    },
  ],
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    // Only when the page has that element: Publications turns its older
    // links (#professional, #enterprise) into the matching row's.
    if (to.hash && document.getElementById(decodeURIComponent(to.hash.slice(1))))
      return { el: to.hash, behavior: 'smooth' }
    return { top: 0 }
  },
})

router.beforeEach(async (to) => {
  if (!to.meta.requiresAuth) return true

  const { ready, user, ensureProfileLoaded, isProfileComplete } = useAuth()
  await ready
  if (!user.value) return { path: '/login', query: { redirect: to.fullPath } }

  if (to.path === '/complete-profile') return true

  await ensureProfileLoaded()
  if (!isProfileComplete()) {
    return { path: '/complete-profile', query: { redirect: to.fullPath } }
  }

  return true
})

router.afterEach((to) => {
  if (to.meta.title && to.meta.description) {
    setMeta({
      title: to.meta.title,
      description: to.meta.description,
      path: to.path,
      noindex: to.meta.noindex,
    })
  }
})

export default router
