<script setup lang="ts">
// "Resend Link" under a "we sent you a link" message (Log in, Sign up,
// pay-first's Check Your Email). Supabase sends at most one email a minute
// per address (Auth > Rate Limits), so the button waits out that minute
// with a countdown, starting from the email just sent, and again after
// each resend. If Supabase still says "too soon", it waits as long as
// Supabase asks.
import { onUnmounted, ref } from 'vue'

export type ResendResult = { ok: true } | { ok: false; retryIn?: number; message?: string }

const props = withDefaults(
  defineProps<{
    send: () => Promise<ResendResult>
    // Seconds between emails: Supabase's per-address minimum.
    cooldown?: number
  }>(),
  { cooldown: 60 },
)

const remaining = ref(0)
const sending = ref(false)
const note = ref('')
let timer: ReturnType<typeof setInterval> | null = null

function wait(seconds: number) {
  remaining.value = Math.max(1, Math.ceil(seconds))
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    remaining.value -= 1
    if (remaining.value <= 0 && timer) {
      clearInterval(timer)
      timer = null
    }
  }, 1000)
}

async function resend() {
  if (sending.value || remaining.value > 0) return
  sending.value = true
  note.value = ''
  const result = await props
    .send()
    .catch(
      (e): ResendResult => ({ ok: false, message: e instanceof Error ? e.message : undefined }),
    )
  sending.value = false
  if (result.ok) {
    note.value = 'Sent again. It can take a minute to arrive.'
    wait(props.cooldown)
  } else if (result.retryIn) {
    note.value = 'A link was sent less than a minute ago. You can ask again shortly.'
    wait(result.retryIn)
  } else {
    note.value = result.message || 'Could not send the link. Please try again in a minute.'
  }
}

wait(props.cooldown)
onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="resend-link">
    <button
      type="button"
      class="resend-link-button"
      :disabled="sending || remaining > 0"
      @click="resend"
    >
      <template v-if="sending">Sending…</template>
      <template v-else-if="remaining > 0">Resend Link in {{ remaining }}s</template>
      <template v-else>Resend Link</template>
    </button>
    <p v-if="note" class="resend-link-note" role="status">{{ note }}</p>
  </div>
</template>

<style scoped>
.resend-link {
  margin: 0 0 0.75rem;
}

.resend-link-button {
  padding: 0.5rem 1rem;
  border: 1px solid var(--color-terracotta);
  border-radius: 0;
  background: transparent;
  color: var(--color-terracotta);
  font: inherit;
  font-size: 0.92rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}

.resend-link-button:hover:not(:disabled),
.resend-link-button:focus-visible {
  background: var(--color-terracotta);
  color: var(--color-surface);
}

.resend-link-button:disabled {
  border-color: var(--rule);
  color: var(--color-text-soft);
  cursor: default;
}

.resend-link-note {
  margin: 0.5rem 0 0;
  font-size: 0.9rem;
  color: var(--color-moss);
}
</style>
