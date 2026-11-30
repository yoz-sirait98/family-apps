<script setup lang="ts">
import { LoaderCircle } from 'lucide-vue-next'

withDefaults(defineProps<{ message?: string }>(), { message: 'Memuat…' })
</script>

<template>
  <div class="loading" role="status" aria-live="polite">
    <LoaderCircle class="spinner" :size="28" aria-hidden="true" />
    <p class="loading-message">{{ message }}</p>
  </div>
</template>

<style scoped>
.loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-10) var(--space-5);
  color: var(--color-primary-strong);
}

.loading-message {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.spinner {
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
