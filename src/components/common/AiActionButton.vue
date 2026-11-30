<script setup lang="ts">
import { computed } from 'vue'
import { LoaderCircle, Sparkles } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    label: string
    loadingLabel?: string
    loading?: boolean
    disabled?: boolean
    offline?: boolean
    variant?: 'primary' | 'soft'
  }>(),
  {
    loadingLabel: 'Memproses AI...',
    loading: false,
    disabled: false,
    offline: false,
    variant: 'primary'
  }
)

defineEmits<{ click: [] }>()

const isDisabled = computed(() => props.loading || props.disabled || props.offline)
const buttonText = computed(() => {
  if (props.loading) return props.loadingLabel
  if (props.offline) return `${props.label} (Offline)`
  return props.label
})
</script>

<template>
  <button
    type="button"
    class="ai-btn"
    :class="`ai-btn--${variant}`"
    :disabled="isDisabled"
    :aria-busy="loading"
    :title="offline ? 'Fitur AI memerlukan koneksi internet' : undefined"
    @click="$emit('click')"
  >
    <LoaderCircle v-if="loading" :size="18" class="ai-btn__spin" aria-hidden="true" />
    <Sparkles v-else :size="18" aria-hidden="true" />
    <span>{{ buttonText }}</span>
  </button>
</template>

<style scoped>
.ai-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-4);
  font-family: var(--font-body);
  font-size: var(--text-sm);
  font-weight: 600;
  border-radius: var(--radius-md);
  border: 1px solid transparent;
  transition:
    background-color var(--duration-fast) ease,
    border-color var(--duration-fast) ease,
    color var(--duration-fast) ease;
}

.ai-btn--primary {
  background: var(--color-primary);
  color: var(--color-on-primary);
}

.ai-btn--primary:hover:not(:disabled) {
  background: var(--color-primary-strong);
}

.ai-btn--primary:active:not(:disabled) {
  background: var(--color-primary-active);
}

.ai-btn--soft {
  background: var(--color-primary-soft);
  color: var(--color-primary-strong);
  border-color: var(--color-border);
}

.ai-btn--soft:hover:not(:disabled) {
  background: var(--tone-mint);
  border-color: var(--color-primary);
}

.ai-btn:disabled {
  background: var(--color-disabled-bg);
  color: var(--color-text-muted);
  border-color: var(--color-border);
}

.ai-btn__spin {
  animation: ai-spin 900ms linear infinite;
}

@keyframes ai-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ai-btn__spin {
    animation: none;
  }
}
</style>
