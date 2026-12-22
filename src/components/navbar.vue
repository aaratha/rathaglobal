<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'
import { useCart } from '../composables/useCart'
import { useLoginLink } from '../composables/useLoginLink'
import { prefetchRoute } from '../utils/prefetchRoute'
import ThemeToggle from './theme-toggle.vue'

const menuOpen = ref(false)
const route = useRoute()
const router = useRouter()
const { user, signOut } = useAuth()
const loginLinkQuery = useLoginLink()
// Shown beside the CTA only once something is in the cart.
const { count: cartCount } = useCart()

function closeMenu() {
  menuOpen.value = false
}

// The menu's LOG OUT (phones only; the masthead has its own on wider
// screens). Same as the masthead's: sign out, then go home.
async function onSignOut() {
  closeMenu()
  await signOut()
  router.push('/')
}

watch(
  () => route.fullPath,
  () => closeMenu(),
)

// Logged out, SUBSCRIBE is the bar's one solid button: like the home
// banner's "Get the full report", it opens Publications with the Pro report
// put in the cart (?add=, see PublicationsView) at the Professional column.
// Once logged in, ACCOUNT takes over that slot (an account holder needn't be
// asked to subscribe). PUBLICATIONS is an ordinary link either way.
const SUBSCRIBE_LINK = {
  path: '/publications',
  query: { add: 'grr-report' },
  hash: '#professional',
}
const ctaTo = computed(() => (user.value ? '/account' : SUBSCRIBE_LINK))
const ctaPrefetch = computed(() => (user.value ? '/account' : '/publications'))
const ctaLabel = computed(() => (user.value ? 'ACCOUNT' : 'SUBSCRIBE'))
</script>

<template>
  <header>
    <nav class="nav-bar" aria-label="Site navigation">
      <div class="nav-right">
        <!-- First, so on phones it sits at the left (see the mobile styles)
             and comes first when tabbing. Hidden on wider screens. -->
        <button
          type="button"
          class="nav-toggle"
          :aria-expanded="menuOpen"
          aria-controls="primary-nav"
          aria-label="Toggle navigation menu"
          @click="menuOpen = !menuOpen"
        >
          <span class="nav-toggle-bar" />
          <span class="nav-toggle-bar" />
          <span class="nav-toggle-bar" />
        </button>
        <RouterLink
          v-if="cartCount > 0"
          to="/cart"
          class="nav-cart"
          :aria-label="`Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`"
        >
          <svg class="nav-cart-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M3 4h2.2l2.1 10.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6.1"
            />
            <circle cx="9.5" cy="19.5" r="1.3" />
            <circle cx="16.5" cy="19.5" r="1.3" />
          </svg>
          <!-- Keyed on the count so it pops each time it changes. -->
          <span :key="cartCount" class="nav-cart-count" aria-hidden="true">{{ cartCount }}</span>
        </RouterLink>
        <RouterLink
          :to="ctaTo"
          class="nav-subscribe"
          :class="{ 'nav-subscribe-cta': !user }"
          @mouseenter="prefetchRoute(ctaPrefetch)"
          ><span class="nav-subscribe-label">{{ ctaLabel }}</span
          ><span v-if="!user" class="nav-subscribe-arrow" aria-hidden="true"
            >&rarr;</span
          ></RouterLink
        >
      </div>
    </nav>

    <div class="nav-drawer-clip">
      <nav
        id="primary-nav"
        class="nav-drawer"
        :class="{ 'nav-drawer-open': menuOpen }"
        aria-label="Primary navigation"
      >
        <RouterLink
          to="/publications"
          @mouseenter="prefetchRoute('/publications')"
          @click="closeMenu"
          >PUBLICATIONS</RouterLink
        >
        <RouterLink to="/media" @mouseenter="prefetchRoute('/media')" @click="closeMenu"
          >MEDIA</RouterLink
        >
        <RouterLink to="/notes" @mouseenter="prefetchRoute('/notes')" @click="closeMenu"
          >NOTES</RouterLink
        >
        <a href="/#about" @click="closeMenu">ABOUT</a>
        <a href="/#contact" @click="closeMenu">CONTACT</a>
        <!-- Phones only: there the masthead's LOG IN / LOG OUT is hidden to
             give the site title its row, so it lives here instead, with
             the theme toggle at the end of its line. -->
        <div class="nav-drawer-auth-row">
          <button v-if="user" type="button" class="nav-drawer-auth" @click="onSignOut">
            LOG OUT
          </button>
          <RouterLink
            v-else
            :to="{ path: '/login', query: loginLinkQuery }"
            class="nav-drawer-auth"
            @click="closeMenu"
            >LOG IN</RouterLink
          >
          <ThemeToggle />
        </div>
        <RouterLink :to="ctaTo" class="nav-drawer-subscribe" @click="closeMenu">{{
          ctaLabel
        }}</RouterLink>
      </nav>
    </div>
  </header>
</template>

<style scoped>
header {
  position: relative;
  isolation: isolate;
}

.nav-bar {
  display: flex;
  align-items: stretch;
  flex-wrap: wrap;
  gap: 1rem;
  /* The height a 38px logo used to give the bar, kept so the links and
     the SUBSCRIBE block keep their proportions. */
  min-height: calc(38px + 2.2rem);
  padding: 1.1rem calc(var(--masthead-inset) - 1rem) 1.1rem var(--masthead-inset);
  border-bottom: 2px solid var(--color-moss);
}

.nav-right {
  display: flex;
  align-items: stretch;
  gap: 0.75rem;
  margin-left: auto;
}

.nav-toggle {
  align-self: center;
}

/* Centred as icon + badge together: the badge rises above the icon, so
   the link sits a little lower than plain centring would put it. */
.nav-cart {
  position: relative;
  top: 0.15rem;
  display: inline-grid;
  place-items: center;
  align-self: center;
  flex-shrink: 0;
  width: 2.9rem;
  height: 2.9rem;
  margin-right: 1.25rem;
  color: var(--color-ink);
  transition: color 180ms ease;
}

.nav-cart:hover,
.nav-cart:focus-visible {
  color: var(--color-terracotta);
}

.nav-cart-icon {
  width: 2rem;
  height: 2rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.nav-cart-icon circle {
  fill: currentColor;
  stroke: none;
}

/* The count, as a small badge on the cart's top corner. */
.nav-cart-count {
  position: absolute;
  top: 0.15rem;
  right: -0.1rem;
  min-width: 1.15rem;
  height: 1.15rem;
  padding: 0 0.3rem;
  border-radius: 999px;
  background: var(--color-terracotta);
  color: var(--color-on-accent);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.68rem;
  font-weight: 700;
  line-height: 1.15rem;
  text-align: center;
  animation: nav-cart-pop 320ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

@keyframes nav-cart-pop {
  from {
    transform: scale(0.4);
  }
  to {
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nav-cart-count {
    animation: none;
  }
}

/* Mirrors .nav-drawer a (the other nav links) - same font, size, color
   and hover - so it reads as one more link. */
.nav-subscribe {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  margin: -0.9rem -1rem -0.9rem 0;
  padding: 0.6rem 1.25rem;
  border: 1px solid transparent;
  background: transparent;
  color: var(--color-ink);
  text-decoration: none;
  font-family: var(--font-serif);
  font-size: 1.5rem;
}

.nav-subscribe:hover,
.nav-subscribe:focus-visible {
  color: var(--color-terracotta);
}

/* Logged out: SUBSCRIBE keeps the nav links' serif type and size, so the
   bar reads as one row, but stands out in terracotta with a short rule under
   it and an arrow; on hover the rule spreads from the centre to the word's
   full width and the arrow nudges on. */
.nav-subscribe.nav-subscribe-cta {
  gap: 0.45rem;
  /* Arrow's end in line with the masthead's LOG IN above. */
  margin-right: -0.25rem;
  color: var(--color-terracotta);
}

.nav-subscribe-label {
  position: relative;
}

.nav-subscribe-label::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -0.2rem;
  width: 1.75rem;
  /* Centred under the word, so it grows out from the middle. */
  transform: translateX(-50%);
  height: 2px;
  border-radius: 2px;
  background: currentColor;
  transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.nav-subscribe-arrow {
  display: inline-block;
  font-size: 1.15rem;
  transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1);
}

.nav-subscribe.nav-subscribe-cta:hover,
.nav-subscribe.nav-subscribe-cta:focus-visible {
  color: var(--color-terracotta-deep);
}

.nav-subscribe.nav-subscribe-cta:hover .nav-subscribe-label::after,
.nav-subscribe.nav-subscribe-cta:focus-visible .nav-subscribe-label::after {
  width: 100%;
}

.nav-subscribe.nav-subscribe-cta:hover .nav-subscribe-arrow,
.nav-subscribe.nav-subscribe-cta:focus-visible .nav-subscribe-arrow {
  transform: translateX(4px);
}

@media (prefers-reduced-motion: reduce) {
  .nav-subscribe-label::after,
  .nav-subscribe-arrow {
    transition: none;
  }
}

.nav-drawer-clip {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  /* The masthead's inset, minus the first link's own left padding
     (1.25rem, from .nav-drawer a below) - so it's the link's *text* that
     lines up with the wordmark above, not just its hit box. */
  padding-left: calc(var(--masthead-inset) - 1.25rem);
  pointer-events: none;
}

.nav-drawer {
  display: flex;
  gap: 1.5rem;
  pointer-events: auto;
}

.nav-drawer a {
  display: inline-block;
  padding: 0.75rem 1.25rem;
  color: var(--color-ink);
  text-decoration: none;
  font-family: var(--font-serif);
  font-size: 1.5rem;
}

.nav-drawer a:hover,
.nav-drawer a:focus-visible {
  color: var(--color-terracotta);
}

/* Hidden outside the mobile drawer - the .nav-subscribe button in the top
   bar already covers desktop/tablet, where .nav-drawer renders as the
   always-visible horizontal nav rather than a collapsible dropdown.
   Selector is qualified with `a` (not just the class) so it outranks the
   shared `.nav-drawer a` rule's own specificity - otherwise that rule's
   `display: inline-block` would win and the button would stay visible. */
.nav-drawer a.nav-drawer-subscribe,
.nav-drawer .nav-drawer-auth {
  display: none;
}

/* The row holding the phone menu's LOG IN and theme toggle: hidden with
   them on wider screens, where the masthead has its own (the phone rule
   below, at the same specificity, shows it). */
.nav-drawer-auth-row {
  display: none;
}

.nav-toggle {
  display: none;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 40px;
  height: 40px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}

.nav-toggle-bar {
  display: block;
  width: 22px;
  height: 2px;
  border-radius: 2px;
  background: var(--color-ink);
  transition:
    transform 0.25s ease,
    opacity 0.2s ease;
}

.nav-toggle[aria-expanded='true'] .nav-toggle-bar:nth-child(1) {
  transform: translateY(7px) rotate(45deg);
}

.nav-toggle[aria-expanded='true'] .nav-toggle-bar:nth-child(2) {
  opacity: 0;
}

.nav-toggle[aria-expanded='true'] .nav-toggle-bar:nth-child(3) {
  transform: translateY(-7px) rotate(-45deg);
}

/* The desktop row (PUBLICATIONS ... CONTACT on the left, SUBSCRIBE / ACCOUNT and
   the cart on the right) needs about 1200px at full size. Below that the
   links shrink in two steps so the two sides don't overlap before the
   phone menu takes over at 640px. */
@media (min-width: 641px) and (max-width: 1200px) {
  /* The first link's text stays in line with the wordmark. */
  .nav-drawer-clip {
    padding-left: calc(var(--masthead-inset) - 0.85rem);
  }

  .nav-drawer {
    gap: 0.5rem;
  }

  .nav-drawer a {
    padding: 0.75rem 0.85rem;
    font-size: 1.25rem;
  }

  .nav-subscribe {
    font-size: 1.25rem;
  }
}

@media (min-width: 641px) and (max-width: 940px) {
  .nav-drawer-clip {
    padding-left: calc(var(--masthead-inset) - 0.6rem);
  }

  .nav-drawer {
    gap: 0;
  }

  .nav-drawer a {
    padding: 0.75rem 0.6rem;
    font-size: 1rem;
  }

  .nav-subscribe {
    padding: 0.6rem 0.9rem;
    font-size: 1rem;
  }

  .nav-cart {
    margin-right: 0.25rem;
  }
}

@media (max-width: 640px) {
  .nav-bar {
    min-height: calc(28px + 1rem);
    padding: 0.5rem 0.75rem;
    border-bottom: none;
  }

  /* The bar's full width, so the menu button can sit at the left and
     the cart stay at the right. */
  .nav-right {
    flex: 1;
    gap: 0.5rem;
    margin-left: 0;
  }

  .nav-toggle {
    margin-right: auto;
  }

  .nav-cart {
    margin-right: 0;
  }

  /* Hidden outright on mobile, not just while the drawer is open - the
     drawer has its own SUBSCRIBE button at the bottom, so this is the only
     place to find it on mobile at any time. Qualified with the ancestor
     class (not `.nav-subscribe` alone) because the global `.button` rule
     (App.vue) sets `display` too, at equal specificity, and is emitted
     later in the final stylesheet than this component's scoped styles -
     an unqualified `.nav-subscribe { display: none }` here was silently
     losing that tie and the button never actually disappeared. */
  .nav-right .nav-subscribe {
    display: none;
  }

  .nav-toggle {
    display: flex;
  }

  .nav-drawer-clip {
    top: 100%;
    bottom: auto;
    display: block;
    padding-left: 0;
    overflow: hidden;
    z-index: -1;
    pointer-events: none;
  }

  .nav-drawer {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    width: 100%;
    gap: 0.25rem;
    padding: 0.5rem 0 0;
    background: var(--color-paper);
    border-bottom: 2px solid var(--color-moss);
    transform: translateY(calc(-100% + 2px));
    transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1);
    pointer-events: none;
  }

  .nav-drawer-open {
    transform: translateY(0);
    pointer-events: auto;
  }

  .nav-drawer a {
    padding: 0.75rem 1.25rem 0.75rem 2rem;
    text-align: left;
    font-size: 1.3rem;
  }

  /* LOG IN / LOG OUT, styled like the menu's other links whether it's a
     link or (signed in) a button. */
  .nav-drawer .nav-drawer-auth {
    display: block;
    width: 100%;
    margin: 0;
    padding: 0.75rem 1.25rem 0.75rem 2rem;
    border: none;
    background: none;
    color: var(--color-ink);
    font-family: var(--font-serif);
    font-size: 1.3rem;
    line-height: inherit;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }

  .nav-drawer .nav-drawer-auth:hover,
  .nav-drawer .nav-drawer-auth:focus-visible {
    color: var(--color-terracotta);
  }

  /* LOG IN and the theme toggle on one line: the link keeps its full
     width as a tap target, the toggle sits at the line's far end. */
  .nav-drawer-auth-row {
    display: flex;
    align-items: center;
  }

  .nav-drawer-auth-row .nav-drawer-auth {
    flex: 1;
    min-width: 0;
  }

  .nav-drawer-auth-row > .theme-toggle {
    flex-shrink: 0;
    width: 2.75rem;
    height: 2.75rem;
    margin-right: 0.75rem;
  }

  .nav-drawer a.nav-drawer-subscribe {
    display: block;
    margin-top: 0.25rem;
    padding: 0.9rem 1.25rem 0.9rem 2rem;
    background: var(--color-terracotta);
    color: var(--color-on-accent);
    font-weight: 700;
  }

  .nav-drawer a.nav-drawer-subscribe:hover,
  .nav-drawer a.nav-drawer-subscribe:focus-visible {
    color: var(--color-on-accent);
    background: var(--color-terracotta-deep);
  }
}
</style>
