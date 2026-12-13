import { createRouter, createWebHistory } from 'vue-router'
import { setMeta } from '../composables/useMeta'
// Imported eagerly (not lazy `() => import(...)`) - these three are the
// highest-traffic, most stylistically complex pages (hero/vine graphics,
// pricing tables, the program table), where the gap between the masthead
// rendering and the route's own JS+CSS chunk arriving reads as a visible
// pop-in. Bundled into the main chunk instead, at the cost of a slightly
// larger initial download.
import HomeView from '../views/HomeView.vue'
import LaunchEventView from '../views/LaunchEventView.vue'
import SubscribeView from '../views/SubscribeView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    description?: string
    noindex?: boolean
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
      component: SubscribeView,
      meta: {
        title: 'Global Remittances Report & Database | Ratha Global',
        description:
          'An independent, biannual account of remittance flows worldwide: coverage, the underlying database, methodology, release schedule, and access tiers for the Global Remittances Report.',
      },
    },
    {
      path: '/launch-event',
      component: LaunchEventView,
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
      path: '/blog/:slug',
      component: () => import('../views/BlogPost.vue'),
    },
    {
      path: '/solutions/:slug',
      component: () => import('../views/SolutionView.vue'),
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
