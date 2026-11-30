<script setup lang="ts">
import { CircleAlert, RefreshCw } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    title?: string
    message?: string
    /** Isi untuk menampilkan tombol coba lagi; komponen mengirim event `retry`. */
    retryLabel?: string
  }>(),
  {
    title: 'Terjadi kesalahan',
    message: 'Coba lagi sebentar lagi.',
    retryLabel: undefined
  }
)

defineEmits<{ retry: [] }>()
</script>

<template>
  <section class="state state-error" role="alert">
    <span class="state-icon" aria-hidden="true"><CircleAlert :size="28" aria-hidden="true" /></span>
    <h2 class="state-title">{{ title }}</h2>
    <p class="state-message">{{ message }}</p>
    <button v-if="retryLabel" type="button" class="btn-app btn-app--ghost state-action" @click="$emit('retry')">
      <RefreshCw :size="18" aria-hidden="true" />
      {{ retryLabel }}
    </button>
  </section>
</template>

<style scoped>
.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-10) var(--space-5);
  text-align: center;
  background: var(--color-danger-soft);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.state-icon {
  display: grid;
  place-items: center;
  width: 3.5rem;
  height: 3.5rem;
  margin-bottom: var(--space-2);
  color: var(--color-danger);
  background: var(--color-surface);
  border-radius: var(--radius-pill);
}

.state-title {
  font-size: var(--text-lg);
}

.state-message {
  max-width: 28rem;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.state-action {
  margin-top: var(--space-3);
}
</style>
