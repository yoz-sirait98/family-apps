<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Activity, CalendarDays, History, Settings } from 'lucide-vue-next'

const route = useRoute()

const tabs = computed(() => [
  {
    key: 'summary',
    label: 'Ringkasan',
    to: '/cycle',
    icon: Activity,
    active: route.name === 'cycle' || route.path === '/cycle'
  },
  {
    key: 'calendar',
    label: 'Kalender',
    to: '/cycle/calendar',
    icon: CalendarDays,
    active: route.name === 'cycle-calendar' || route.path.startsWith('/cycle/calendar')
  },
  {
    key: 'history',
    label: 'Riwayat',
    to: '/cycle/history',
    icon: History,
    active: route.name === 'cycle-history' || route.path.startsWith('/cycle/history')
  },
  {
    key: 'settings',
    label: 'Pengaturan',
    to: '/cycle/settings',
    icon: Settings,
    active: route.name === 'cycle-settings' || route.path.startsWith('/cycle/settings')
  }
])
</script>

<template>
  <nav class="cycle-tabs" aria-label="Navigasi modul siklus haid">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="tab.to"
      class="cycle-tab"
      :class="{ 'is-active': tab.active }"
      :aria-current="tab.active ? 'page' : undefined"
    >
      <component :is="tab.icon" :size="18" aria-hidden="true" />
      <span>{{ tab.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.cycle-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-1);
  padding: var(--space-1);
  margin-bottom: var(--space-5);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.cycle-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text-muted);
  border-radius: var(--radius-md);
  text-align: center;
  transition:
    background-color var(--duration-fast) ease,
    color var(--duration-fast) ease,
    box-shadow var(--duration-fast) ease;
}

.cycle-tab:hover {
  color: var(--color-heading);
}

.cycle-tab.is-active {
  background: var(--color-surface);
  color: var(--color-cycle-strong);
  box-shadow: var(--shadow-sm);
}

@media (min-width: 640px) {
  .cycle-tabs {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    max-width: 34rem;
  }
}
</style>
