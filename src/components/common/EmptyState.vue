<script setup lang="ts">
import type { Component } from 'vue'
import { Inbox } from 'lucide-vue-next'

withDefaults(defineProps<{ title: string; message?: string; icon?: Component }>(), {
  message: undefined,
  icon: Inbox
})
</script>

<template>
  <section class="state state-empty">
    <span class="state-icon" aria-hidden="true"><component :is="icon" :size="28" aria-hidden="true" /></span>
    <h2 class="state-title">{{ title }}</h2>
    <p v-if="message" class="state-message">{{ message }}</p>
    <div v-if="$slots.default" class="state-action"><slot /></div>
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
  background: var(--color-surface);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-lg);
}

.state-icon {
  display: grid;
  place-items: center;
  width: 3.5rem;
  height: 3.5rem;
  margin-bottom: var(--space-2);
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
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
