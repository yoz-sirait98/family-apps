<script setup lang="ts">
import { Sparkles } from 'lucide-vue-next'

withDefaults(
  defineProps<{
    title?: string
    message?: string
    remainingToday?: number | null
  }>(),
  {
    title: 'Draf dibuat oleh AI',
    message: 'Periksa dan sesuaikan hasilnya terlebih dahulu sebelum disimpan.',
    remainingToday: null
  }
)
</script>

<template>
  <aside class="ai-draft" role="status">
    <span class="ai-draft__icon" aria-hidden="true">
      <Sparkles :size="18" aria-hidden="true" />
    </span>
    <div class="ai-draft__body">
      <div class="ai-draft__head">
        <strong class="ai-draft__title">{{ title }}</strong>
        <span v-if="remainingToday !== null" class="ai-draft__quota">
          Sisa kuota hari ini: {{ remainingToday }}
        </span>
      </div>
      <p class="ai-draft__message">{{ message }}</p>
    </div>
    <div v-if="$slots.actions" class="ai-draft__actions">
      <slot name="actions" />
    </div>
  </aside>
</template>

<style scoped>
.ai-draft {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--tone-lavender);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.ai-draft__icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 2rem;
  height: 2rem;
  color: var(--color-primary-strong);
  background: var(--color-surface);
  border-radius: var(--radius-pill);
}

.ai-draft__body {
  flex: 1 1 14rem;
  min-width: 0;
}

.ai-draft__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.ai-draft__title {
  font-family: var(--font-heading);
  font-size: var(--text-sm);
  color: var(--color-heading);
}

.ai-draft__quota {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  background: var(--color-surface);
  padding: 2px var(--space-2);
  border-radius: var(--radius-pill);
  border: 1px solid var(--color-border);
}

.ai-draft__message {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.ai-draft__actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-left: auto;
}
</style>
