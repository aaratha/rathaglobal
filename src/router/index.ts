import { createRouter, createWebHistory } from 'vue-router'
import { setMeta } from '../composables/useMeta'
import { useAuth } from '../composables/useAuth'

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
      component: () => import('../views/HomeView.vue'),
      meta: {
        title: 'Ratha Global | Remittances & Development Finance Advisory',
        description:
          'Ratha Global provides advisory and analytical services on remittances, cross-border payments, diaspora bonds, sovereign ratings, structured finance, and investment risk guarantees.',
      },
    },
    {
      path: '/blog',
      component: () => import('../views/BlogIndex.vue'),
      meta: {
        title: 'Publications | Ratha Global',
        description:
          'Briefs, reports, and blog posts on remittances, diaspora finance, sovereign ratings, and global development from Ratha Global.',
      },
    },
    {
      path: '/press',
      component: () => import('../views/PressView.vue'),
      meta: {
        title: 'Press | Ratha Global',
        description:
          'Press releases from Ratha Global, together with interviews and commentary by Dilip Ratha on remittances, migration, and development finance, including BBC World Service, Bloomberg, and The Daily Star.',
      },
    },
    {
      path: '/media',
      redirect: '/press',
    },
    {
      path: '/subscribe',
      component: () => import('../views/SubscribeView.vue'),
      meta: {
        title: 'Global Remittances Report & Database | Ratha Global',
        description:
          'An independent, biannual account of remittance flows worldwide: coverage, the underlying database, methodology, release schedule, and access tiers for the Global Remittances Report.',
      },
    },
    {
      path: '/launch-event',
      component: () => import('../views/LaunchEventView.vue'),
      meta: {
        title: 'Virtual Launch Event | Global Remittances Report | Ratha Global',
        description:
          'Join the virtual launch of the Global Remittances Report on December 16, 2026: program, speakers, and how to register.',
      },
    },
    {
      path: '/privacy',
      component: () => import('../views/PrivacyPolicyView.vue'),
      meta: {
        title: 'Privacy Policy | Ratha Global',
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
      path: '/blog/:slug',
      component: () => import('../views/BlogPost.vue'),
    },
    {
      path: '/solutions/:slug',
      component: () => import('../views/SolutionView.vue'),
    },
    // Gated behind an account, same as /account* below - creating one is
    // also the lead-capture step (name/company/country) that used to be a
    // separate form in front of the free Open Access items specifically;
    // now every item, free or paid, is only ever opened from here.
    {
      path: '/products',
      component: () => import('../views/ProductsView.vue'),
      meta: {
        title: 'Products | Ratha Global',
        description: 'Reports and data products from Ratha Global.',
        noindex: true,
        requiresAuth: true,
      },
    },
    {
      path: '/products/:slug',
      component: () => import('../views/ProductDetailView.vue'),
      meta: {
        noindex: true,
        requiresAuth: true,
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
    {
      path: '/forgot-password',
      component: () => import('../views/ForgotPasswordView.vue'),
      meta: {
        title: 'Reset your password | Ratha Global',
        description: 'Request a link to reset your Ratha Global account password.',
        noindex: true,
      },
    },
    {
      path: '/reset-password',
      component: () => import('../views/ResetPasswordView.vue'),
      meta: {
        title: 'Set a new password | Ratha Global',
        description: 'Set a new password for your Ratha Global account.',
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
        title: 'Purchase history | Ratha Global',
        description: 'Your Ratha Global purchase history.',
        noindex: true,
        requiresAuth: true,
      },
    },
    {
      path: '/account/owned',
      component: () => import('../views/OwnedProductsView.vue'),
      meta: {
        title: 'Your products | Ratha Global',
        description: 'Reports and data you own, ready to access.',
        noindex: true,
        requiresAuth: true,
      },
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
    if (to.hash) return { el: to.hash, behavior: 'smooth' }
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
