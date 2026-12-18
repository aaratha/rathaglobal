import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { vLightbox } from './composables/useLightbox'

const app = createApp(App)

app.use(router)
app.directive('lightbox', vLightbox)

app.mount('#app')
