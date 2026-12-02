<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Activity, Pill, Ruler, Stethoscope, Syringe } from 'lucide-vue-next'

const route = useRoute()

const tabs = computed(() => [
  {
    key: 'summary',
    label: 'Ringkasan',
    to: '/health',
    icon: Activity,
    active: route.name === 'health' || route.path === '/health'
  },
  {
    key: 'vaccinations',
    label: 'Imunisasi',
    to: '/health/vaccinations',
    icon: Syringe,
    active: route.name === 'health-vaccinations' || route.path.startsWith('/health/vaccinations')
  },
  {
    key: 'medications',
    label: 'Obat',
    to: '/health/medications',
    icon: Pill,
    active: route.name === 'health-medications' || route.path.startsWith('/health/medications')
  },
  {
    key: 'measurements',
    label: 'Pengukuran',
    to: '/health/measurements',
    icon: Ruler,
    active: route.name === 'health-measurements' || route.path.startsWith('/health/measurements')
  },
  {
    key: 'visits',
    label: 'Kunjungan',
    to: '/health/visits',
    icon: Stethoscope,
    active: route.name === 'health-visits' || route.path.startsWith('/health/visits')
  }
])
</script>

<template>
  <nav class="health-tabs" aria-label="Navigasi modul kesehatan keluarga">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="tab.to"
      class="health-tab"
      :class="{ 'is-active': tab.active }"
      :aria-current="tab.active ? 'page' : undefined"
    >
      <component :is="tab.icon" :size="18" aria-hidden="true" />
      <span>{{ tab.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.health-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-1);
  padding: var(--space-1);
  margin-bottom: var(--space-5);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.health-tab {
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

.health-tab:hover {
  color: var(--color-heading);
}

.health-tab.is-active {
  background: var(--color-surface);
  color: var(--color-primary-strong);
  box-shadow: var(--shadow-sm);
}

@media (min-width: 640px) {
  .health-tabs {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    max-width: 42rem;
  }
}
</style>
