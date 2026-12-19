import { shallowRef, type Directive } from 'vue'

// Full-screen image viewer. One viewer (components/image-lightbox.vue) is
// mounted in App.vue; any image can open it, either with the v-lightbox
// directive (registered globally in main.ts) or, for HTML we don't write
// ourselves such as rendered Markdown, with enhanceImagesIn().
//
//   <img src="..." alt="..." v-lightbox />            caption from a parent <figure>'s figcaption
//   <img src="..." alt="..." v-lightbox="'Caption'" /> explicit caption
//
// The alt text always stays on the image for screen readers; it is only shown
// as a visible caption when passed explicitly.

export interface LightboxImage {
  src: string
  alt: string
  caption: string
}

export const lightboxImage = shallowRef<LightboxImage | null>(null)

// The element that opened the viewer, so focus can go back to it on close.
let opener: HTMLElement | null = null

export function openLightbox(image: LightboxImage, from?: HTMLElement | null) {
  opener = from ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
  lightboxImage.value = image
}

export function closeLightbox() {
  if (!lightboxImage.value) return
  lightboxImage.value = null
  const el = opener
  opener = null
  // Only hand focus back if the opener is still on the page (a route change
  // may have removed it).
  if (el && el.isConnected) el.focus({ preventScroll: true })
}

// Caption per image, kept outside the DOM so directive updates can change it.
const captions = new WeakMap<HTMLImageElement, string | undefined>()

function captionFor(img: HTMLImageElement): string {
  const explicit = captions.get(img)
  if (explicit !== undefined) return explicit.trim()
  const figure = img.closest('figure')
  const figcaption = figure?.querySelector('figcaption')
  return figcaption?.textContent?.trim() ?? ''
}

function openFrom(img: HTMLImageElement) {
  // currentSrc respects srcset/picture; fall back to src.
  const src = img.currentSrc || img.src
  if (!src) return
  openLightbox({ src, alt: img.alt, caption: captionFor(img) }, img)
}

function onClick(event: MouseEvent) {
  const img = event.currentTarget as HTMLImageElement
  // Let modified clicks (open image in new tab etc.) behave as usual.
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  openFrom(img)
}

// Enter opens on keydown, Space on keyup, like a native button. Opening Space
// on keydown would move focus to the viewer's close button before the key is
// released, and the keyup could then press it.
function onKeydown(event: KeyboardEvent) {
  if (event.key === ' ') {
    event.preventDefault() // no page scroll
  } else if (event.key === 'Enter' && !event.repeat) {
    event.preventDefault()
    openFrom(event.currentTarget as HTMLImageElement)
  }
}

function onKeyup(event: KeyboardEvent) {
  if (event.key !== ' ') return
  event.preventDefault()
  openFrom(event.currentTarget as HTMLImageElement)
}

function labelFor(img: HTMLImageElement): string {
  return img.alt ? `Enlarge image: ${img.alt}` : 'Enlarge image'
}

/** Makes one image open the viewer on click, Enter or Space. Safe to call twice. */
export function makeZoomable(img: HTMLImageElement, caption?: string) {
  captions.set(img, caption)
  // An image inside a link keeps the link's behaviour.
  if (img.closest('a, button')) return
  if (img.dataset.lightbox === 'on') return
  img.dataset.lightbox = 'on'
  img.classList.add('lightbox-trigger')
  img.tabIndex = 0
  img.setAttribute('role', 'button')
  img.setAttribute('aria-haspopup', 'dialog')
  img.setAttribute('aria-label', labelFor(img))
  img.addEventListener('click', onClick)
  img.addEventListener('keydown', onKeydown)
  img.addEventListener('keyup', onKeyup)
}

export function removeZoomable(img: HTMLImageElement) {
  if (img.dataset.lightbox !== 'on') return
  delete img.dataset.lightbox
  img.classList.remove('lightbox-trigger')
  img.removeAttribute('tabindex')
  img.removeAttribute('role')
  img.removeAttribute('aria-haspopup')
  img.removeAttribute('aria-label')
  img.removeEventListener('click', onClick)
  img.removeEventListener('keydown', onKeydown)
  img.removeEventListener('keyup', onKeyup)
}

/** Makes every image inside a container zoomable (for v-html content). */
export function enhanceImagesIn(root: HTMLElement | null | undefined) {
  if (!root) return
  root.querySelectorAll('img').forEach((img) => makeZoomable(img))
}

export const vLightbox: Directive<HTMLImageElement, string | undefined> = {
  mounted(el, binding) {
    makeZoomable(el, binding.value)
  },
  updated(el, binding) {
    captions.set(el, binding.value)
    // The alt text may have changed with the data.
    if (el.dataset.lightbox === 'on') el.setAttribute('aria-label', labelFor(el))
  },
  beforeUnmount(el) {
    removeZoomable(el)
  },
}
