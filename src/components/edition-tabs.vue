<script setup lang="ts">
import { computed } from 'vue'
import { ALL_EDITIONS_DISCOUNT_PERCENT, EDITIONS } from '../lib/tiers'

// Quiet tabs for choosing which edition(s) of a tier's items to get: one
// tab per edition, plus "Both" with the discount for taking every edition
// at once. v-model is the list of chosen edition ids. Only rendered for a
// tier with more than one edition (TierInfo.editions).
const props = defineProps<{ editions: string[]; modelValue: string[]; label: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const options = computed(() => {
  const single = props.editions.map((id) => {
    const edition = EDITIONS.find((e) => e.id === id)
    return {
      key: id,
      value: [id],
      label: edition?.label ?? id,
      note: edition?.preorder ? 'Pre-order' : '',
    }
  })
  return props.editions.length > 1
    ? [
        ...single,
        {
          key: 'all',
          value: [...props.editions],
          label: props.editions.length === 2 ? 'Both' : 'All',
          note: `${ALL_EDITIONS_DISCOUNT_PERCENT}% off`,
        },
      ]
    : single
})

function isSelected(value: string[]) {
  return (
    value.length === props.modelValue.length && value.every((id) => props.modelValue.includes(id))
  )
}
</script>

<template>
  <div class="edition-tabs" role="radiogroup" :aria-label="label">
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
  border-bottom: 1px solid rgba(168, 137, 88, 0.35);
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
</style>
