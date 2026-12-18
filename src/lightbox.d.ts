// Types the global v-lightbox directive (registered in main.ts) for templates.
import type { vLightbox } from './composables/useLightbox'

declare module 'vue' {
  interface GlobalDirectives {
    vLightbox: typeof vLightbox
  }
}

export {}
