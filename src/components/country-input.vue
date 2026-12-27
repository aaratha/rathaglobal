<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { findCountry, matchedAlias, searchCountries, type Country } from '../lib/countries'

// A country field: type to narrow the list, then pick with a click,
// Enter or Tab, and the field takes the country's standard name (lib/
// countries.ts), so "usa" or "Korea, Rep." is stored as "United States"
// or "South Korea". Leaving the field with an exact match (name, other name or
// ISO code) does the same. Anything else is left as typed but marked
// invalid, so a form with native validation won't submit it.
//
// The WAI-ARIA combobox pattern (list autocomplete): a real text input
// with role="combobox", its options in a listbox it controls, the active
// option named by aria-activedescendant. Arrows move through the list,
// Enter picks the highlighted option (or the top match), Escape closes
// (and, when already closed, clears).

const props = withDefaults(
  defineProps<{
    modelValue: string
    id?: string
    required?: boolean
    placeholder?: string
  }>(),
  { id: undefined, required: false, placeholder: '' },
)

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const uid = useId()
const inputId = computed(() => props.id ?? `country-${uid}`)
const listId = computed(() => `${inputId.value}-list`)

const input = ref<HTMLInputElement | null>(null)
const open = ref(false)
const active = ref(-1)

const options = computed<Country[]>(() => searchCountries(props.modelValue, 8))
const activeId = computed(() =>
  open.value && active.value >= 0 ? `${listId.value}-${active.value}` : undefined,
)

const MESSAGE = 'Choose a country from the list.'

// Native validity: empty is the "required" attribute's business; text
// that isn't a country is invalid.
function updateValidity() {
  const el = input.value
  if (!el) return
  const text = props.modelValue.trim()
  el.setCustomValidity(text && !findCountry(text) ? MESSAGE : '')
}

watch(
  () => props.modelValue,
  () => nextTick(updateValidity),
  { immediate: true },
)

function onInput(event: Event) {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
  open.value = true
  active.value = -1
}

function choose(country: Country) {
  emit('update:modelValue', country.name)
  open.value = false
  active.value = -1
}

function onKeydown(event: KeyboardEvent) {
  const count = options.value.length
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      if (!open.value) {
        open.value = true
        active.value = 0
      } else if (count) {
        active.value = (active.value + 1) % count
      }
      break
    case 'ArrowUp':
      event.preventDefault()
      if (!open.value) {
        open.value = true
        active.value = count - 1
      } else if (count) {
        active.value = (active.value - 1 + count) % count
      }
      break
    case 'Enter': {
      // The highlighted option, or the top match when none is.
      const pick = open.value ? options.value[Math.max(active.value, 0)] : undefined
      if (pick && props.modelValue.trim()) {
        event.preventDefault()
        choose(pick)
      }
      break
    }
    case 'Tab':
      if (open.value && active.value >= 0 && options.value[active.value] && props.modelValue) {
        choose(options.value[active.value]!)
      }
      break
    case 'Escape':
      if (open.value) {
        event.preventDefault()
        open.value = false
      } else if (props.modelValue) {
        event.preventDefault()
        emit('update:modelValue', '')
      }
      break
  }
}

// An exact match fills in the standard name on the way out.
function onBlur() {
  open.value = false
  const match = findCountry(props.modelValue)
  if (match && match.name !== props.modelValue) emit('update:modelValue', match.name)
}

// Keeps the active option in view as the arrows move through the list.
watch(active, (index) => {
  if (index < 0) return
  nextTick(() =>
    document.getElementById(`${listId.value}-${index}`)?.scrollIntoView({ block: 'nearest' }),
  )
})
</script>

<template>
  <div class="country-input">
    <input
      :id="inputId"
      ref="input"
      :value="modelValue"
      type="text"
      role="combobox"
      aria-autocomplete="list"
      :aria-expanded="open && options.length > 0 ? 'true' : 'false'"
      :aria-controls="listId"
      :aria-activedescendant="activeId"
      :required="required"
      :placeholder="placeholder"
      autocomplete="country-name"
      spellcheck="false"
      @input="onInput"
      @keydown="onKeydown"
      @focus="open = true"
      @click="open = true"
      @blur="onBlur"
    />
    <ul
      v-show="open && options.length > 0"
      :id="listId"
      role="listbox"
      class="country-input-list"
      :aria-label="'Countries'"
    >
      <li
        v-for="(country, index) in options"
        :id="`${listId}-${index}`"
        :key="country.code"
        role="option"
        class="country-input-option"
        :class="{ 'country-input-option-active': index === active }"
        :aria-selected="index === active ? 'true' : 'false'"
        @mousedown.prevent="choose(country)"
        @mousemove="active = index"
      >
        {{ country.name
        }}<span v-if="matchedAlias(country, modelValue)" class="country-input-alias">
          {{ matchedAlias(country, modelValue) }}</span
        >
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* The site's field: square, a fine rule, the accent on focus. A form can
   tint the field with --field-bg (the request form does, to match its
   other fields). */
.country-input {
  position: relative;
  display: flex;
  flex-direction: column;
}

.country-input input {
  width: 100%;
  padding: 0.6rem 0.75rem;
  border: 1px solid var(--rule);
  border-radius: 0;
  background: var(--field-bg, var(--color-paper));
  color: var(--color-ink);
  font: inherit;
  transition:
    border-color 0.15s ease,
    background-color 0.15s ease;
}

.country-input input:hover {
  border-color: var(--rule-strong);
}

.country-input input:focus-visible {
  border-color: var(--color-terracotta);
  background: var(--color-paper);
  outline: none;
  box-shadow: 0 0 0 1px var(--color-terracotta);
}

/* The list: the page's paper under the field, a fine rule, at most eight
   rows; the active one marked with the accent along its edge. */
.country-input-list {
  position: absolute;
  top: calc(100% + 2px);
  left: 0;
  right: 0;
  z-index: 20;
  max-height: 16rem;
  margin: 0;
  padding: 0.25rem 0;
  overflow-y: auto;
  border: 1px solid var(--rule-strong);
  background: var(--color-paper);
  box-shadow: 0 8px 24px rgba(14, 20, 24, 0.12);
  list-style: none;
}

.country-input-option {
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-left: 2px solid transparent;
  color: var(--color-ink);
  font-size: 0.95rem;
  line-height: 1.3;
  cursor: pointer;
}

.country-input-alias {
  margin-left: 0.5rem;
  color: var(--color-moss);
  font-size: 0.85rem;
}

.country-input-option-active {
  border-left-color: var(--color-terracotta);
  background: color-mix(in srgb, var(--color-terracotta) 8%, var(--color-paper));
}
</style>
