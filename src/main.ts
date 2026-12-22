import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { vLightbox } from './composables/useLightbox'
import { restoreTheme } from './lib/themes'

// Before the first render, so a returning visitor's theme doesn't flash
// the default first.
restoreTheme()

const app = createApp(App)

app.use(router)
app.directive('lightbox', vLightbox)

app.mount('#app')
