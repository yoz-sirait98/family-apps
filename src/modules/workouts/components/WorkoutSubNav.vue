<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ClipboardList, Dumbbell, Sparkles } from 'lucide-vue-next'

const route = useRoute()

const tabs = computed(() => [
  {
    key: 'plans',
    label: 'Program',
    to: '/workout',
    icon: ClipboardList,
    active:
      route.name === 'workout' ||
      route.path === '/workout' ||
      route.path.startsWith('/workout/plans')
  },
  {
    key: 'exercises',
    label: 'Pustaka Gerakan',
    to: '/workout/exercises',
    icon: Dumbbell,
    active: route.name === 'workout-exercises' || route.path.startsWith('/workout/exercises')
  },
  {
    key: 'ai',
    label: 'AI Coach',
    to: '/workout/ai',
    icon: Sparkles,
    active: route.name === 'workout-ai' || route.path.startsWith('/workout/ai')
  }
])
</script>

<template>
  <nav class="workout-tabs" aria-label="Navigasi modul workout">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="tab.to"
      class="workout-tab"
      :class="{ 'is-active': tab.active }"
      :aria-current="tab.active ? 'page' : undefined"
    >
      <component :is="tab.icon" :size="18" aria-hidden="true" />
      <span>{{ tab.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.workout-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-1);
  padding: var(--space-1);
  margin-bottom: var(--space-5);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.workout-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  min-height: var(--touch-target);
  padding: var(--space-2);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-text-muted);
  border-radius: var(--radius-md);
  text-align: center;
  transition:
    background-color var(--duration-fast) ease,
    color var(--duration-fast) ease,
    box-shadow var(--duration-fast) ease;
}

.workout-tab:hover {
  color: var(--color-heading);
}

.workout-tab.is-active {
  background: var(--color-surface);
  color: var(--color-primary-strong);
  box-shadow: var(--shadow-sm);
}

@media (min-width: 640px) {
  .workout-tabs {
    display: inline-grid;
    min-width: 25rem;
  }

  .workout-tab {
    gap: var(--space-2);
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
  }
}
</style>
