import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { vLightbox } from './composables/useLightbox'
import { restoreTheme } from './lib/themes'
import { watchCheckoutReturn } from './lib/checkoutRedirect'

// Before the first render, so a returning visitor's theme doesn't flash
// the default first.
restoreTheme()

// A page restored by Back from Stripe's checkout reloads, so it isn't
// stale (see lib/checkoutRedirect.ts).
watchCheckoutReturn()

const app = createApp(App)

app.use(router)
app.directive('lightbox', vLightbox)

app.mount('#app')
