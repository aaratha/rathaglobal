<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { prefetchRoute } from '../utils/prefetchRoute'

const year = new Date().getFullYear()
</script>

<template>
  <footer>
    <div class="footer-content">
      <div class="footer-brand">
        <img src="/ratha_global_new_no_border.png" alt="Ratha Global logo" />
        <div>
          <p class="brand-name">RATHA GLOBAL</p>
          <p class="tagline">Advice, analytics, and solutions for global development finance.</p>
        </div>
      </div>

      <nav aria-label="Footer navigation">
        <RouterLink to="/">Home</RouterLink>
        <RouterLink to="/publications" @mouseenter="prefetchRoute('/publications')"
          >Publications</RouterLink
        >
        <RouterLink to="/media" @mouseenter="prefetchRoute('/media')">Media</RouterLink>
        <RouterLink to="/notes" @mouseenter="prefetchRoute('/notes')">Notes</RouterLink>
        <a href="/#contact">Contact</a>
        <a href="mailto:contact@rathaglobal.com">contact@rathaglobal.com</a>
      </nav>
    </div>

    <p class="copyright">
      &copy; {{ year }} Ratha Global. All rights reserved.
      <span class="legal-links">
        <RouterLink to="/privacy" @mouseenter="prefetchRoute('/privacy')">Privacy Notice</RouterLink>
        <RouterLink to="/terms" @mouseenter="prefetchRoute('/terms')">Terms of Service</RouterLink>
      </span>
    </p>
  </footer>
</template>

<style scoped>
footer {
  border-top: 1px solid var(--rule);
  padding: 3rem 3rem 1.75rem;
}

.footer-content {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 2rem;
  max-width: 72rem;
  margin: 0 auto;
}

.footer-brand {
  display: flex;
  align-items: flex-start;
  gap: 0.85rem;
  max-width: 26rem;
}

.footer-brand img {
  height: 40px;
  width: auto;
  flex: 0 0 auto;
}

.brand-name {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-indigo);
}

.tagline {
  margin: 0.3rem 0 0;
  font-size: 0.92rem;
  line-height: 1.5;
  color: var(--color-ink);
}

nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
}

nav a {
  color: var(--color-ink);
  text-decoration: none;
  font-size: 0.95rem;
  font-weight: 600;
}

nav a:hover,
nav a:focus-visible {
  color: var(--color-terracotta);
}

.copyright {
  max-width: 72rem;
  margin: 2.25rem auto 0;
  padding-top: 1.25rem;
  color: var(--color-moss);
  font-size: 0.82rem;
  text-align: center;
}

.legal-links {
  display: inline-flex;
  gap: 1rem;
  margin-left: 1rem;
}

.legal-links a {
  color: var(--color-moss);
  text-decoration: underline;
  font-size: inherit;
  font-weight: inherit;
}

.legal-links a:hover,
.legal-links a:focus-visible {
  color: var(--color-terracotta);
}

@media (max-width: 640px) {
  footer {
    padding-left: 1.5rem;
    padding-right: 1.5rem;
  }

  .footer-content {
    flex-direction: column;
    align-items: flex-start;
    gap: 1.5rem;
  }

  .footer-brand {
    max-width: none;
  }

  /* Two columns across the full width, not one indented column that
     leaves the right half of the footer empty; the email, the longest,
     takes a row of its own. */
  .footer-content > nav {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    gap: 0.85rem 1.5rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--rule-soft);
  }

  nav a {
    overflow-wrap: anywhere;
  }

  nav a[href^='mailto:'] {
    grid-column: 1 / -1;
  }

  /* The copyright and legal links left-aligned like everything above,
     the links on a line of their own. */
  .copyright {
    margin-top: 1.75rem;
    text-align: left;
    line-height: 1.6;
  }

  .legal-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1.25rem;
    margin: 0.4rem 0 0;
  }
}
</style>
