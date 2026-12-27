<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { EDITIONS } from '../lib/tiers'

// Quiet tabs for choosing which edition(s) of a tier's items to get: one
// tab per edition, plus "Both" for taking every edition at once, with
// discountPercent noted on it when there is one: that much off the later
// edition's price ("33% off June 2027"). v-model is the list of chosen
// edition ids. Only rendered for a
// tier with more than one edition (TierInfo.editions). compact: a small
// rounded group with a calendar icon and short dates ("Dec 2026"), to sit
// on the same line as a heading.
const props = defineProps<{
  editions: string[]
  modelValue: string[]
  label: string
  compact?: boolean
  discountPercent?: number
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const options = computed(() => {
  const single = props.editions.map((id) => {
    const edition = EDITIONS.find((e) => e.id === id)
    return {
      key: id,
      value: [id],
      label: (props.compact ? shortLabel(edition?.label) : edition?.label) ?? id,
      note: edition?.preorder ? 'Pre-order' : '',
    }
  })
  // The later edition, which the discount is taken off.
  const later = single[single.length - 1]?.label ?? ''
  return props.editions.length > 1
    ? [
        ...single,
        {
          key: 'all',
          value: [...props.editions],
          label: props.editions.length === 2 ? 'Both' : 'All',
          note: props.discountPercent ? `${props.discountPercent}% off ${later}` : '',
        },
      ]
    : single
})

// "December 2026" -> "Dec 2026".
function shortLabel(label: string | undefined) {
  return label?.replace(/^(\w{3})\w*/, '$1')
}

function isSelected(value: string[]) {
  return (
    value.length === props.modelValue.length && value.every((id) => props.modelValue.includes(id))
  )
}

// Compact: one filled pill slides to the chosen option rather than each
// option filling in and out. It follows the chosen button's box, kept in
// step on every choice and resize; it only animates once placed, so it
// doesn't sweep in on load.
const group = ref<HTMLElement | null>(null)
const pill = ref<{ left: number; width: number } | null>(null)
const pillReady = ref(false)

function placePill() {
  if (!props.compact || !group.value) return
  const chosen = group.value.querySelector<HTMLElement>('.edition-tab-selected')
  pill.value = chosen ? { left: chosen.offsetLeft, width: chosen.offsetWidth } : null
}

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  placePill()
  requestAnimationFrame(() => (pillReady.value = true))
  if (props.compact && group.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(placePill)
    resizeObserver.observe(group.value)
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())
watch(
  () => props.modelValue,
  () => nextTick(placePill),
  { deep: true },
)
</script>

<template>
  <div
    ref="group"
    class="edition-tabs"
    :class="{ 'edition-tabs-compact': compact }"
    role="radiogroup"
    :aria-label="label"
  >
    <span
      v-if="compact && pill"
      class="edition-tabs-pill"
      :class="{ 'edition-tabs-pill-ready': pillReady }"
      :style="{ transform: `translateX(${pill.left}px)`, width: `${pill.width}px` }"
      aria-hidden="true"
    />
    <svg
      v-if="compact"
      class="edition-tabs-icon"
      viewBox="0 0 16 16"
      width="13"
      height="13"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="3"
        width="12"
        height="11"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
      />
      <path
        d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
      />
    </svg>
    <button
      v-for="option in options"
      :key="option.key"
      type="button"
      role="radio"
      class="edition-tab"
      :class="{ 'edition-tab-selected': isSelected(option.value) }"
      :aria-checked="isSelected(option.value)"
      @click="emit('update:modelValue', option.value)"
    >
      {{ option.label }}
      <span v-if="option.note" class="edition-tab-note">{{ option.note }}</span>
    </button>
  </div>
</template>

<style scoped>
/* Underline tabs rather than boxed buttons - a quiet choice inside the
   column, not another call to action next to the bundle button. */
.edition-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.1rem;
  border-bottom: 1px solid var(--rule);
}

.edition-tab {
  display: inline-flex;
  align-items: baseline;
  gap: 0.35rem;
  margin: 0 0 -1px;
  padding: 0.35rem 0 0.45rem;
  border: none;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--color-moss);
  font-family: 'Helvetica Neue', Arial, sans-serif;
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  cursor: pointer;
  transition:
    color 0.2s ease,
    border-color 0.2s ease;
}

.edition-tab:hover,
.edition-tab:focus-visible {
  color: var(--color-indigo);
}

.edition-tab-selected {
  border-bottom-color: var(--color-terracotta);
  color: var(--color-indigo);
}

.edition-tab-note {
  color: var(--color-terracotta);
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

/* Compact: a small rounded group beside a heading, the chosen option
   on a filled pill that slides between them. */
.edition-tabs-compact {
  position: relative;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.15rem;
  padding: 0.15rem;
  border: 1px solid var(--rule);
  border-radius: 999px;
}

.edition-tabs-icon {
  flex: none;
  margin: 0 0.2rem 0 0.45rem;
  color: var(--color-moss);
}

.edition-tabs-compact .edition-tab {
  align-items: center;
  gap: 0.3rem;
  margin: 0;
  padding: 0.22rem 0.6rem;
  border: none;
  border-radius: 999px;
  position: relative;
  z-index: 1;
  font-size: 0.66rem;
  letter-spacing: 0.05em;
  transition: color 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

.edition-tabs-compact .edition-tab-selected {
  color: var(--color-on-accent);
}

.edition-tabs-pill {
  position: absolute;
  top: 0.15rem;
  bottom: 0.15rem;
  left: 0;
  border-radius: 999px;
  background: var(--color-indigo);
}

.edition-tabs-pill-ready {
  transition:
    transform 0.45s cubic-bezier(0.22, 1, 0.36, 1),
    width 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

@media (prefers-reduced-motion: reduce) {
  .edition-tabs-pill-ready,
  .edition-tabs-compact .edition-tab {
    transition: none;
  }
}

.edition-tabs-compact .edition-tab-note {
  font-size: 0.6rem;
}

/* Phones: one line, a little tighter. */
@media (max-width: 480px) {
  .edition-tabs-compact {
    flex-wrap: nowrap;
  }

  .edition-tabs-compact .edition-tab {
    padding: 0.22rem 0.45rem;
    letter-spacing: 0.02em;
  }

  .edition-tabs-icon {
    margin-left: 0.35rem;
  }
}

.edition-tabs-compact .edition-tab-note {
  transition: color 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}

.edition-tabs-compact .edition-tab-selected .edition-tab-note {
  color: color-mix(in srgb, var(--color-on-accent) 80%, transparent);
}
</style>
