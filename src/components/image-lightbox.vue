<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { closeLightbox, lightboxImage } from '../composables/useLightbox'

// Full-screen viewer for images opened with v-lightbox (see
// composables/useLightbox.ts). With a mouse, the image floats on a 3D plane:
// it tilts a little toward the pointer, drifts against it, and its shadow and
// highlight move at different rates, so the layers read as depth (parallax).
// Touch screens and "reduce motion" get the plain full-screen image.

// Motion tuning. Keep these small: the effect should be felt, not noticed.
const MAX_TILT_DEG = 6 // rotation at the window edge
const MAX_SHIFT_PX = 12 // image drift, against the pointer
const SHADOW_SHIFT_PX = 22 // shadow drift, further than the image, so it reads as lift
const CAPTION_SHIFT_PX = 4 // caption drift, less than the image, so it sits on another layer
const SMOOTHING_S = 0.14 // time constant of the easing toward the pointer
const MAX_UPSCALE = 2 // never blow a small image up more than this
const PERSPECTIVE_PX = 1400 // camera distance for the tilt; larger is flatter

const route = useRoute()

const closeEl = ref<HTMLButtonElement | null>(null)
const planeEl = ref<HTMLElement | null>(null)
const shadowEl = ref<HTMLElement | null>(null)
const sheenEl = ref<HTMLElement | null>(null)
const imageEl = ref<HTMLImageElement | null>(null)
const captionEl = ref<HTMLElement | null>(null)

const imageWidth = ref<number | null>(null)
const imageHeight = ref<number | null>(null)

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)')

function motionEnabled() {
  return !reducedMotion.matches && finePointer.matches
}

// Pointer position in -1..1 from the window centre (target), and the eased
// value that is drawn (current).
const target = { x: 0, y: 0 }
const current = { x: 0, y: 0 }
let frame = 0
let lastTime = 0

function render() {
  const { x, y } = current
  if (planeEl.value) {
    planeEl.value.style.transform =
      `perspective(${PERSPECTIVE_PX}px) ` +
      `translate3d(${(-x * MAX_SHIFT_PX).toFixed(2)}px, ${(-y * MAX_SHIFT_PX).toFixed(2)}px, 0) ` +
      `rotateX(${(-y * MAX_TILT_DEG).toFixed(3)}deg) rotateY(${(x * MAX_TILT_DEG).toFixed(3)}deg)`
  }
  if (shadowEl.value) {
    shadowEl.value.style.transform = `translate3d(${(-x * SHADOW_SHIFT_PX).toFixed(2)}px, ${(
      -y * SHADOW_SHIFT_PX
    ).toFixed(2)}px, 0)`
  }
  if (sheenEl.value) {
    sheenEl.value.style.setProperty('--sheen-x', `${(50 + x * 50).toFixed(1)}%`)
    sheenEl.value.style.setProperty('--sheen-y', `${(50 + y * 50).toFixed(1)}%`)
    sheenEl.value.style.opacity = Math.min(1, Math.hypot(x, y)).toFixed(3)
  }
  if (captionEl.value) {
    captionEl.value.style.transform = `translate3d(${(-x * CAPTION_SHIFT_PX).toFixed(2)}px, ${(
      -y * CAPTION_SHIFT_PX
    ).toFixed(2)}px, 0)`
  }
}

function tick(time: number) {
  const dt = lastTime ? Math.min(0.1, (time - lastTime) / 1000) : 1 / 60
  lastTime = time
  // Frame-rate independent exponential easing.
  const k = 1 - Math.exp(-dt / SMOOTHING_S)
  current.x += (target.x - current.x) * k
  current.y += (target.y - current.y) * k
  const settled = Math.abs(target.x - current.x) < 0.0005 && Math.abs(target.y - current.y) < 0.0005
  if (settled) {
    current.x = target.x
    current.y = target.y
  }
  render()
  frame = settled ? 0 : window.requestAnimationFrame(tick)
}

function startLoop() {
  if (frame) return
  lastTime = 0
  frame = window.requestAnimationFrame(tick)
}

function stopLoop() {
  if (frame) window.cancelAnimationFrame(frame)
  frame = 0
}

function resetMotion() {
  stopLoop()
  target.x = target.y = current.x = current.y = 0
  render()
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerType === 'touch' || !motionEnabled()) return
  const w = window.innerWidth || 1
  const h = window.innerHeight || 1
  target.x = Math.max(-1, Math.min(1, (event.clientX / w) * 2 - 1))
  target.y = Math.max(-1, Math.min(1, (event.clientY / h) * 2 - 1))
  startLoop()
}

function onPointerLeave() {
  target.x = 0
  target.y = 0
  if (motionEnabled()) startLoop()
  else resetMotion()
}

// Fit the image to the window (leaving room for the close button and the
// caption), allowing a small image to grow a little. The CSS max sizes on
// .lightbox-image are only the fallback before the image has loaded.
function fitImage() {
  const img = imageEl.value
  if (!img || !img.naturalWidth || !img.naturalHeight) return
  const vw = window.innerWidth
  const vh = window.innerHeight
  const narrow = vw <= 640
  const caption = captionEl.value ? captionEl.value.offsetHeight + 18 : 0
  const padding = narrow ? 88 : 112 // .lightbox top + bottom padding
  const maxW = Math.min(vw * (narrow ? 0.94 : 0.86), vw - 24)
  const maxH = Math.max(120, Math.min(vh * (narrow ? 0.74 : 0.8), vh - padding - caption))
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, MAX_UPSCALE)
  imageWidth.value = Math.round(img.naturalWidth * scale)
  imageHeight.value = Math.round(img.naturalHeight * scale)
}

function onClick(event: MouseEvent) {
  // Clicking the picture itself does nothing; anywhere else closes.
  if (event.target === imageEl.value) return
  closeLightbox()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeLightbox()
  } else if (event.key === 'Tab') {
    // The close button is the only control, so keep focus on it.
    event.preventDefault()
    closeEl.value?.focus()
  }
}

// Scroll lock: keep the page still behind the viewer, and pad for the
// scrollbar so the page doesn't shift sideways.
let savedOverflow = ''
let savedPaddingRight = ''

function lockScroll() {
  const html = document.documentElement
  const scrollbar = window.innerWidth - html.clientWidth
  savedOverflow = html.style.overflow
  savedPaddingRight = document.body.style.paddingRight
  html.style.overflow = 'hidden'
  if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`
}

function unlockScroll() {
  document.documentElement.style.overflow = savedOverflow
  document.body.style.paddingRight = savedPaddingRight
}

function onOpen() {
  imageWidth.value = null
  imageHeight.value = null
  lockScroll()
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', fitImage)
  nextTick(() => {
    resetMotion()
    fitImage()
    closeEl.value?.focus({ preventScroll: true })
  })
}

function onClose() {
  stopLoop()
  unlockScroll()
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', fitImage)
}

watch(
  () => lightboxImage.value !== null,
  (open, wasOpen) => {
    if (open && !wasOpen) onOpen()
    else if (!open && wasOpen) onClose()
  },
)

// A new image while open (not used today, but cheap to support).
watch(
  () => lightboxImage.value?.src,
  (src, oldSrc) => {
    if (src && oldSrc && src !== oldSrc) nextTick(fitImage)
  },
)

watch(
  () => route.fullPath,
  () => closeLightbox(),
)

onUnmounted(() => {
  if (lightboxImage.value) onClose()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="lightbox" :duration="{ enter: 280, leave: 200 }">
      <div
        v-if="lightboxImage"
        class="lightbox"
        role="dialog"
        aria-modal="true"
        :aria-label="lightboxImage.alt ? `Image: ${lightboxImage.alt}` : 'Image'"
        @click="onClick"
        @pointermove="onPointerMove"
        @pointerleave="onPointerLeave"
      >
        <button
          ref="closeEl"
          type="button"
          class="lightbox-close"
          aria-label="Close image"
          @click.stop="closeLightbox"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path
              d="M6 6l12 12M18 6L6 18"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
            />
          </svg>
        </button>

        <figure class="lightbox-stage">
          <div class="lightbox-frame">
            <div ref="planeEl" class="lightbox-plane">
              <div ref="shadowEl" class="lightbox-shadow" aria-hidden="true" />
              <img
                ref="imageEl"
                class="lightbox-image"
                :src="lightboxImage.src"
                :alt="lightboxImage.alt"
                :width="imageWidth ?? undefined"
                :height="imageHeight ?? undefined"
                :style="
                  imageWidth && imageHeight
                    ? { width: `${imageWidth}px`, height: `${imageHeight}px` }
                    : undefined
                "
                decoding="async"
                draggable="false"
                @load="fitImage"
              />
              <div ref="sheenEl" class="lightbox-sheen" aria-hidden="true" />
            </div>
          </div>
          <figcaption v-if="lightboxImage.caption" ref="captionEl" class="lightbox-caption">
            {{ lightboxImage.caption }}
          </figcaption>
        </figure>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
/* Images that open the viewer (set by v-lightbox). Global, because the
   images live in many components and in rendered Markdown. */
.lightbox-trigger {
  cursor: zoom-in;
}

.lightbox-trigger:focus-visible {
  outline: 2px solid var(--color-terracotta);
  outline-offset: 3px;
}
</style>

<style scoped>
.lightbox {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4.5rem 1.5rem 2.5rem;
  background: rgba(17, 23, 22, 0.88);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  cursor: zoom-out;
  overscroll-behavior: contain;
  touch-action: pinch-zoom;
}

.lightbox-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.1rem;
  margin: 0;
  max-width: 100%;
  max-height: 100%;
}

/* .lightbox-frame carries the open/close zoom, so it never fights the
   per-frame transform on the plane inside it (set in render()). */
.lightbox-plane {
  position: relative;
  transform-origin: 50% 50%;
  will-change: transform;
}

.lightbox-shadow {
  position: absolute;
  inset: 4% 3% -3%;
  z-index: -1;
  background: rgba(0, 0, 0, 0.55);
  filter: blur(28px);
  will-change: transform;
  pointer-events: none;
}

.lightbox-image {
  display: block;
  max-width: 86vw;
  max-height: 80vh;
  width: auto;
  height: auto;
  /* Paper behind transparent images, painted above the shadow. */
  background: var(--color-paper);
  border: 1px solid rgba(168, 137, 88, 0.35);
  cursor: default;
  user-select: none;
  -webkit-user-drag: none;
}

/* A soft highlight that follows the pointer across the surface. */
.lightbox-sheen {
  position: absolute;
  inset: 0;
  opacity: 0;
  pointer-events: none;
  background: radial-gradient(
    circle at var(--sheen-x, 50%) var(--sheen-y, 50%),
    rgba(255, 255, 255, 0.16),
    rgba(255, 255, 255, 0) 55%
  );
  mix-blend-mode: soft-light;
}

.lightbox-caption {
  max-width: min(46rem, 86vw);
  margin: 0;
  color: rgba(243, 239, 230, 0.86);
  font-size: 0.9rem;
  line-height: 1.5;
  text-align: center;
  cursor: default;
  will-change: transform;
}

.lightbox-close {
  position: absolute;
  top: 1rem;
  right: 1rem;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 1px solid rgba(243, 239, 230, 0.35);
  border-radius: 50%;
  background: rgba(23, 33, 31, 0.55);
  color: var(--color-paper);
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.lightbox-close:hover {
  background: rgba(23, 33, 31, 0.85);
  border-color: rgba(243, 239, 230, 0.7);
}

.lightbox-close:focus-visible {
  outline: 2px solid var(--color-saffron);
  outline-offset: 3px;
}

/* Open and close. */
.lightbox-enter-active,
.lightbox-leave-active {
  transition: opacity 0.24s ease;
}

.lightbox-leave-active {
  transition-duration: 0.18s;
}

.lightbox-enter-active .lightbox-frame,
.lightbox-leave-active .lightbox-frame {
  transition:
    transform 0.28s cubic-bezier(0.2, 0.7, 0.2, 1),
    opacity 0.28s ease;
}

.lightbox-leave-active .lightbox-frame {
  transition-duration: 0.18s;
}

.lightbox-enter-from,
.lightbox-leave-to {
  opacity: 0;
}

.lightbox-enter-from .lightbox-frame,
.lightbox-leave-to .lightbox-frame {
  transform: scale(0.95);
  opacity: 0;
}

@media (max-width: 640px) {
  .lightbox {
    padding: 4rem 0.75rem 1.5rem;
  }

  .lightbox-image {
    max-width: 94vw;
    max-height: 74vh;
  }

  .lightbox-close {
    top: 0.75rem;
    right: 0.75rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .lightbox-enter-active .lightbox-frame,
  .lightbox-leave-active .lightbox-frame {
    transition: opacity 0.15s ease;
  }

  .lightbox-enter-from .lightbox-frame,
  .lightbox-leave-to .lightbox-frame {
    transform: none;
  }

  .lightbox-sheen {
    display: none;
  }
}
</style>
