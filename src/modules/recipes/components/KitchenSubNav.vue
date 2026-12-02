<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ChefHat, Refrigerator, ShoppingBasket, Sparkles } from 'lucide-vue-next'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { usePantryStore } from '@/modules/pantry/stores/pantry'
import { useShoppingStore } from '@/modules/shopping/stores/shopping'

const route = useRoute()
const householdStore = useHouseholdStore()
const pantryStore = usePantryStore()
const shoppingStore = useShoppingStore()

onMounted(() => {
  if (householdStore.family?.id) {
    if (!pantryStore.loaded && !pantryStore.loading) {
      void pantryStore.loadAvailable()
    }
    if (!shoppingStore.loaded && !shoppingStore.loading) {
      void shoppingStore.ensureLoaded()
    }
  }
})

const urgentCount = computed(() => pantryStore.urgentItems.length)
const shoppingUncheckedCount = computed(() => shoppingStore.totalUncheckedActiveCount)

const tabs = computed(() => [
  {
    key: 'recipes',
    label: 'Resep',
    to: '/recipes',
    icon: ChefHat,
    active: route.name === 'recipes' || route.path === '/recipes',
    badge: 0,
    badgeTone: 'danger' as const,
    badgeLabel: ''
  },
  {
    key: 'pantry',
    label: 'Kulkas & Stok',
    to: '/recipes/pantry',
    icon: Refrigerator,
    active: route.name === 'recipes-pantry' || route.path === '/recipes/pantry',
    badge: urgentCount.value,
    badgeTone: 'danger' as const,
    badgeLabel: `${urgentCount.value} bahan perlu perhatian`
  },
  {
    key: 'shopping',
    label: 'Belanja',
    to: '/shopping',
    icon: ShoppingBasket,
    active: route.name === 'shopping' || route.path.startsWith('/shopping'),
    badge: shoppingUncheckedCount.value,
    badgeTone: 'primary' as const,
    badgeLabel: `${shoppingUncheckedCount.value} barang belum dibeli`
  },
  {
    key: 'ai',
    label: 'AI Masak',
    to: '/recipes/ai',
    icon: Sparkles,
    active: route.name === 'recipes-ai' || route.path === '/recipes/ai',
    badge: 0,
    badgeTone: 'danger' as const,
    badgeLabel: ''
  }
])
</script>

<template>
  <nav class="kitchen-tabs" aria-label="Navigasi dapur, belanja, dan AI resep">
    <RouterLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="tab.to"
      class="kitchen-tab"
      :class="{ 'is-active': tab.active }"
      :aria-current="tab.active ? 'page' : undefined"
    >
      <component :is="tab.icon" :size="18" aria-hidden="true" />
      <span>{{ tab.label }}</span>
      <span
        v-if="tab.badge > 0"
        class="kitchen-tab__badge"
        :class="{ 'kitchen-tab__badge--primary': tab.badgeTone === 'primary' }"
        :aria-label="tab.badgeLabel"
      >
        {{ tab.badge }}
      </span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.kitchen-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-1);
  padding: var(--space-1);
  margin-bottom: var(--space-5);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.kitchen-tab {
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

.kitchen-tab:hover {
  color: var(--color-heading);
}

.kitchen-tab.is-active {
  background: var(--color-surface);
  color: var(--color-primary-strong);
  box-shadow: var(--shadow-sm);
}

.kitchen-tab__badge {
  display: inline-grid;
  place-items: center;
  min-width: 1.25rem;
  height: 1.25rem;
  padding: 0 5px;
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--color-on-primary);
  background: var(--color-danger);
  border-radius: var(--radius-pill);
}

.kitchen-tab__badge--primary {
  background: var(--color-primary-strong);
}

@media (min-width: 640px) {
  .kitchen-tabs {
    display: inline-grid;
    grid-template-columns: repeat(4, auto);
    min-width: 28rem;
  }

  .kitchen-tab {
    gap: var(--space-2);
    padding: var(--space-2) var(--space-4);
    font-size: var(--text-sm);
  }
}
</style>
