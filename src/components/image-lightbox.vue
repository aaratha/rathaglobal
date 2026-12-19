<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { closeLightbox, lightboxImage } from '../composables/useLightbox'

// Full-screen viewer for images opened with v-lightbox (see
// composables/useLightbox.ts). Scroll (or pinch on a trackpad or touch screen)
// zooms toward the pointer; when zoomed, drag to pan; double-click or double
// tap toggles zoom.

const MAX_UPSCALE = 2 // never blow a small image up more than this to fit
const MAX_ZOOM = 8 // furthest zoom, relative to the fitted size
const WHEEL_SPEED = 0.0015 // zoom per pixel of mouse-wheel scroll
const PINCH_SPEED = 0.01 // zoom per pixel of trackpad pinch (ctrl + wheel)
const DOUBLE_CLICK_ZOOM = 2.5
const SMOOTHING_S = 0.045 // time constant of the easing toward the target zoom; small, so it tracks the wheel closely

const route = useRoute()

const closeEl = ref<HTMLButtonElement | null>(null)
const planeEl = ref<HTMLElement | null>(null)
const imageEl = ref<HTMLImageElement | null>(null)
const captionEl = ref<HTMLElement | null>(null)

const imageWidth = ref<number | null>(null)
const imageHeight = ref<number | null>(null)
const zoomed = ref(false)
const dragging = ref(false)

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

// Zoom and pan: where we're heading (target) and what is drawn (current).
const target = { s: 1, x: 0, y: 0 }
const current = { s: 1, x: 0, y: 0 }
let frame = 0
let lastTime = 0

function render() {
  if (planeEl.value) {
    const { s, x, y } = current
    planeEl.value.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${s.toFixed(4)})`
  }
}

function tick(time: number) {
  const dt = lastTime ? Math.min(0.1, (time - lastTime) / 1000) : 1 / 60
  lastTime = time
  const k = 1 - Math.exp(-dt / SMOOTHING_S)
  // Ease the scale in log space, so zooming in and out feel the same.
  current.s = Math.exp(Math.log(current.s) + (Math.log(target.s) - Math.log(current.s)) * k)
  current.x += (target.x - current.x) * k
  current.y += (target.y - current.y) * k
  const settled =
    Math.abs(target.s - current.s) < 0.0005 &&
    Math.abs(target.x - current.x) < 0.1 &&
    Math.abs(target.y - current.y) < 0.1
  if (settled) Object.assign(current, target)
  render()
  frame = settled ? 0 : window.requestAnimationFrame(tick)
}

function animate() {
  if (reducedMotion.matches) {
    stopLoop()
    Object.assign(current, target)
    render()
    return
  }
  if (frame) return
  lastTime = 0
  frame = window.requestAnimationFrame(tick)
}

function stopLoop() {
  if (frame) window.cancelAnimationFrame(frame)
  frame = 0
}

function resetZoom(immediate = false) {
  Object.assign(target, { s: 1, x: 0, y: 0 })
  zoomed.value = false
  if (immediate) {
    stopLoop()
    Object.assign(current, target)
    render()
  } else animate()
}

// Keep the zoomed image covering at least its fitted area, so it can't be
// panned off into the dark.
function clampPan() {
  const w = imageWidth.value ?? imageEl.value?.offsetWidth ?? 0
  const h = imageHeight.value ?? imageEl.value?.offsetHeight ?? 0
  const maxX = ((target.s - 1) * w) / 2
  const maxY = ((target.s - 1) * h) / 2
  target.x = Math.max(-maxX, Math.min(maxX, target.x))
  target.y = Math.max(-maxY, Math.min(maxY, target.y))
}

// Zoom to scale `next`, keeping the image point under (clientX, clientY) still.
function zoomAt(next: number, clientX: number, clientY: number) {
  const plane = planeEl.value
  if (!plane) return
  next = Math.max(1, Math.min(MAX_ZOOM, next))
  // Centre of the plane without our transform (offset* ignore transforms).
  const rect = plane.getBoundingClientRect()
  const cx = rect.left + rect.width / 2 - current.x
  const cy = rect.top + rect.height / 2 - current.y
  // The point under the pointer, in unscaled plane coordinates (from the target state).
  const qx = (clientX - cx - target.x) / target.s
  const qy = (clientY - cy - target.y) / target.s
  target.s = next
  target.x = clientX - cx - next * qx
  target.y = clientY - cy - next * qy
  clampPan()
  zoomed.value = next > 1.001
  if (!zoomed.value) Object.assign(target, { s: 1, x: 0, y: 0 })
  animate()
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  let dy = event.deltaY
  if (event.deltaMode === 1) dy *= 16
  else if (event.deltaMode === 2) dy *= window.innerHeight
  const speed = event.ctrlKey ? PINCH_SPEED : WHEEL_SPEED
  zoomAt(target.s * Math.exp(-dy * speed), event.clientX, event.clientY)
}

let lastDoubleTap = 0

function onDoubleClick(event: MouseEvent) {
  if (event.target !== imageEl.value) return
  if (performance.now() - lastDoubleTap < 600) return // already handled as a double tap
  toggleZoomAt(event.clientX, event.clientY)
}

function toggleZoomAt(clientX: number, clientY: number) {
  if (zoomed.value) resetZoom()
  else zoomAt(DOUBLE_CLICK_ZOOM, clientX, clientY)
}

// Pointer gestures: drag to pan while zoomed (mouse: on the image; touch:
// anywhere), two-finger pinch to zoom around the fingers, double tap to
// toggle zoom. Gestures follow the fingers directly, without easing.
type Point = { x: number; y: number }
const pointers = new Map<number, Point>()
let gestureMoved = false // a drag or pinch happened, so the click that follows must not close
let drag = { px: 0, py: 0, x: 0, y: 0 }
let pinch = { dist: 1, s: 1, qx: 0, qy: 0, cx: 0, cy: 0 }
let lastTap = { t: 0, x: 0, y: 0 }
let downAt = { x: 0, y: 0 }

function planeCentre() {
  const rect = planeEl.value!.getBoundingClientRect()
  return { cx: rect.left + rect.width / 2 - current.x, cy: rect.top + rect.height / 2 - current.y }
}

function jumpToTarget() {
  stopLoop()
  Object.assign(current, target)
  render()
}

function startDrag(x: number, y: number) {
  dragging.value = true
  drag = { px: x, py: y, x: target.x, y: target.y }
}

function firstPointers(): [Point, Point] {
  const [a, b] = [...pointers.values()]
  return [a ?? { x: 0, y: 0 }, b ?? a ?? { x: 0, y: 0 }]
}

function startPinch() {
  const [a, b] = firstPointers()
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const { cx, cy } = planeCentre()
  jumpToTarget()
  pinch = {
    dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    s: target.s,
    qx: (mx - cx - target.x) / target.s,
    qy: (my - cy - target.y) / target.s,
    cx,
    cy,
  }
  dragging.value = false
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) return
  const touch = event.pointerType !== 'mouse'
  // Mouse only grabs the image itself, and only when zoomed.
  if (!touch && (!zoomed.value || event.target !== imageEl.value)) return
  if (event.target === closeEl.value || closeEl.value?.contains(event.target as Node)) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  if (pointers.size === 1) {
    gestureMoved = false
    downAt = { x: event.clientX, y: event.clientY }
    if (zoomed.value) startDrag(event.clientX, event.clientY)
  } else if (pointers.size === 2) {
    gestureMoved = true
    startPinch()
  }
  if (!touch) event.preventDefault()
}

function onPointerMove(event: PointerEvent) {
  const p = pointers.get(event.pointerId)
  if (!p) return
  p.x = event.clientX
  p.y = event.clientY
  if (pointers.size >= 2) {
    const [a, b] = firstPointers()
    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    const next = Math.max(
      1,
      Math.min(MAX_ZOOM, (pinch.s * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.dist),
    )
    target.s = next
    target.x = mx - pinch.cx - next * pinch.qx
    target.y = my - pinch.cy - next * pinch.qy
    clampPan()
    zoomed.value = next > 1.001
    jumpToTarget()
    return
  }
  if (Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 6) gestureMoved = true
  if (!dragging.value) return
  target.x = drag.x + event.clientX - drag.px
  target.y = drag.y + event.clientY - drag.py
  clampPan()
  current.x = target.x
  current.y = target.y
  if (!frame) render() // a zoom still in flight keeps drawing on its own
}

function onPointerUp(event: PointerEvent) {
  if (!pointers.has(event.pointerId)) return
  pointers.delete(event.pointerId)
  if (pointers.size === 1) {
    // Pinch to one finger: carry on as a drag from where that finger is.
    const [rest] = firstPointers()
    if (zoomed.value) startDrag(rest.x, rest.y)
    else dragging.value = false
    return
  }
  if (pointers.size > 0) return
  dragging.value = false
  if (!zoomed.value) resetZoom()
  // Double tap (touch only; a mouse gets dblclick).
  if (event.pointerType !== 'mouse' && !gestureMoved && event.type === 'pointerup') {
    const now = performance.now()
    const near = Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 30
    if (now - lastTap.t < 300 && near) {
      lastTap.t = 0
      lastDoubleTap = now
      gestureMoved = true // keep the click from closing
      toggleZoomAt(event.clientX, event.clientY)
    } else {
      lastTap = { t: now, x: event.clientX, y: event.clientY }
    }
  }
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
  clampPan()
  animate()
}

function onClick(event: MouseEvent) {
  // Clicking the picture itself does nothing; anywhere else closes. A click
  // that ends a drag or pinch is not a click.
  if (gestureMoved) {
    gestureMoved = false
    return
  }
  if (event.target === imageEl.value) return
  closeLightbox()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeLightbox()
  } else if (event.key === '+' || event.key === '=' || event.key === '-' || event.key === '0') {
    event.preventDefault()
    if (event.key === '0') return resetZoom()
    const factor = event.key === '-' ? 1 / 1.5 : 1.5
    zoomAt(target.s * factor, window.innerWidth / 2, window.innerHeight / 2)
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
    resetZoom(true)
    fitImage()
    closeEl.value?.focus({ preventScroll: true })
  })
}

function onClose() {
  stopLoop()
  dragging.value = false
  pointers.clear()
  gestureMoved = false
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
    if (src && oldSrc && src !== oldSrc) {
      resetZoom(true)
      nextTick(fitImage)
    }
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
        :class="{ 'is-zoomed': zoomed, 'is-dragging': dragging }"
        @click="onClick"
        @wheel="onWheel"
        @dblclick="onDoubleClick"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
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
  overflow: hidden;
  overscroll-behavior: contain;
  /* Pinch and drag are handled here, not by the browser's page zoom. */
  touch-action: none;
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
   per-frame zoom/pan transform on the plane inside it (set in render()). */
.lightbox-plane {
  position: relative;
  z-index: 1;
  transform-origin: 50% 50%;
  will-change: transform;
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
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
  cursor: zoom-in;
  user-select: none;
  -webkit-user-drag: none;
}

.is-zoomed .lightbox-image {
  cursor: grab;
}

.is-dragging .lightbox-image {
  cursor: grabbing;
}

.lightbox-caption {
  max-width: min(46rem, 86vw);
  margin: 0;
  color: rgba(243, 239, 230, 0.86);
  font-size: 0.9rem;
  line-height: 1.5;
  text-align: center;
  cursor: default;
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
}
</style>
