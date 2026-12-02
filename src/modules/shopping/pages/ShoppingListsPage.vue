<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChefHat,
  MapPin,
  Plus,
  Refrigerator,
  ShoppingBasket
} from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import KitchenSubNav from '@/modules/recipes/components/KitchenSubNav.vue'
import ShoppingListFormModal from '@/modules/shopping/components/ShoppingListFormModal.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { formatRupiah } from '@/modules/shopping/services/shoppingService'
import { useShoppingStore } from '@/modules/shopping/stores/shopping'
import type { SaveShoppingListInput, ShoppingListSummary } from '@/modules/shopping/types/shopping'
import { diffDays, formatMediumDate, getTodayIso } from '@/utils/date'

const router = useRouter()
const householdStore = useHouseholdStore()
const shoppingStore = useShoppingStore()
const toast = useToast()

const statusTab = ref<'active' | 'completed'>('active')
const createModalOpen = ref(false)
const savingList = ref(false)

onMounted(() => {
  if (householdStore.family?.id) {
    void shoppingStore.ensureLoaded()
  }
})

watch(
  () => householdStore.family?.id,
  (familyId) => {
    if (familyId && !shoppingStore.loaded && !shoppingStore.loading) {
      void shoppingStore.loadOverview()
    }
  }
)

const displayedSummaries = computed<ShoppingListSummary[]>(() =>
  statusTab.value === 'active'
    ? shoppingStore.activeListSummaries
    : shoppingStore.completedListSummaries
)

const hasAnyList = computed(() => shoppingStore.lists.length > 0)

function retryLoad(): void {
  void shoppingStore.loadOverview()
}

function formatPlannedLabel(iso: string | null): string | null {
  if (!iso) return null
  const delta = diffDays(getTodayIso(), iso)
  if (delta === 0) return 'Hari ini'
  if (delta === 1) return 'Besok'
  if (delta === -1) return 'Kemarin'
  return formatMediumDate(iso)
}

function progressPercent(summary: ShoppingListSummary): number {
  if (summary.totalItems === 0) return 0
  return Math.round((summary.checkedItems / summary.totalItems) * 100)
}

async function handleCreateList(input: SaveShoppingListInput): Promise<void> {
  savingList.value = true
  try {
    const created = await shoppingStore.createList(input)
    createModalOpen.value = false
    toast.success(`Daftar "${created.title}" siap diisi.`)
    await router.push({ name: 'shopping-detail', params: { id: created.id } })
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal membuat daftar belanja.')
  } finally {
    savingList.value = false
  }
}
</script>

<template>
  <div class="shopping-page">
    <KitchenSubNav />

    <header class="shopping-hero">
      <div class="shopping-hero__text">
        <h1>Daftar Belanja</h1>
        <p>
          Pisahkan belanjaan menurut toko atau waktu, centang barang per lorong saat di tempat, lalu simpan bahan pangan ke Stok Kulkas.
        </p>
      </div>

      <div class="shopping-hero__actions">
        <button
          type="button"
          class="btn-app btn-app--primary"
          @click="createModalOpen = true"
        >
          <Plus :size="18" aria-hidden="true" />
          <span>Buat daftar baru</span>
        </button>
      </div>
    </header>

    <LoadingState
      v-if="shoppingStore.loading && !shoppingStore.loaded"
      message="Memuat daftar belanja keluarga..."
    />

    <ErrorState
      v-else-if="shoppingStore.error"
      title="Daftar belanja belum bisa dimuat"
      :message="shoppingStore.error"
      retry-label="Muat ulang"
      @retry="retryLoad"
    />

    <template v-else-if="shoppingStore.loaded">
      <section
        v-if="hasAnyList"
        class="summary-strip"
        aria-label="Ringkasan belanja aktif"
      >
        <div class="summary-stat">
          <span class="summary-stat__label">Daftar aktif</span>
          <strong class="summary-stat__value">{{ shoppingStore.activeLists.length }}</strong>
        </div>
        <div class="summary-stat">
          <span class="summary-stat__label">Belum dibeli</span>
          <strong class="summary-stat__value">{{ shoppingStore.totalUncheckedActiveCount }} barang</strong>
        </div>
        <div v-if="shoppingStore.hasAnyActivePricedItem" class="summary-stat">
          <span class="summary-stat__label">Perkiraan aktif</span>
          <strong class="summary-stat__value">{{ formatRupiah(shoppingStore.totalActiveEstimatedRp) }}</strong>
        </div>
      </section>

      <div v-if="hasAnyList" class="filter-bar" role="group" aria-label="Filter status daftar belanja">
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': statusTab === 'active' }"
          :aria-pressed="statusTab === 'active'"
          @click="statusTab = 'active'"
        >
          <span>Aktif ({{ shoppingStore.activeLists.length }})</span>
        </button>
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': statusTab === 'completed' }"
          :aria-pressed="statusTab === 'completed'"
          @click="statusTab = 'completed'"
        >
          <span>Selesai ({{ shoppingStore.completedLists.length }})</span>
        </button>
      </div>

      <EmptyState
        v-if="statusTab === 'active' && displayedSummaries.length === 0"
        title="Belum ada daftar belanja aktif"
        message="Buat daftar untuk pasar mingguan, supermarket, atau ambil langsung bahan yang kurang dari halaman Resep."
        :icon="ShoppingBasket"
      >
        <div class="empty-actions">
          <button
            type="button"
            class="btn-app btn-app--primary"
            @click="createModalOpen = true"
          >
            <Plus :size="18" aria-hidden="true" />
            <span>Buat daftar belanja pertama</span>
          </button>
          <RouterLink :to="{ name: 'recipes' }" class="btn-app btn-app--ghost">
            <ChefHat :size="18" aria-hidden="true" />
            <span>Ambil dari Resep</span>
          </RouterLink>
        </div>
      </EmptyState>

      <EmptyState
        v-else-if="statusTab === 'completed' && displayedSummaries.length === 0"
        title="Belum ada riwayat daftar selesai"
        message="Daftar yang sudah ditandai selesai berbelanja akan tersimpan di tab ini sebagai catatan."
        :icon="CheckCircle2"
      />

      <ul v-else class="lists-grid">
        <li
          v-for="summary in displayedSummaries"
          :key="summary.list.id"
          class="shopping-card"
          :class="{ 'is-completed': summary.list.status === 'completed' }"
        >
          <div class="shopping-card__top">
            <div class="shopping-card__heading">
              <h2>
                <RouterLink
                  :to="{ name: 'shopping-detail', params: { id: summary.list.id } }"
                  class="shopping-card__link"
                >
                  {{ summary.list.title }}
                </RouterLink>
              </h2>
              <div class="shopping-card__meta">
                <span v-if="summary.list.storeName" class="meta-item">
                  <MapPin :size="14" aria-hidden="true" />
                  <span>{{ summary.list.storeName }}</span>
                </span>
                <span v-if="formatPlannedLabel(summary.list.plannedFor)" class="meta-item">
                  <Calendar :size="14" aria-hidden="true" />
                  <span>{{ formatPlannedLabel(summary.list.plannedFor) }}</span>
                </span>
              </div>
            </div>

            <span
              class="status-pill"
              :class="summary.list.status === 'completed' ? 'status-pill--success' : ''"
            >
              {{ summary.list.status === 'completed' ? 'Selesai' : 'Aktif' }}
            </span>
          </div>

          <p v-if="summary.list.notes" class="shopping-card__notes">
            {{ summary.list.notes }}
          </p>

          <div class="progress-block">
            <div class="progress-block__labels">
              <span>
                <template v-if="summary.totalItems === 0">Belum ada barang</template>
                <template v-else>
                  <strong>{{ summary.checkedItems }}</strong> dari {{ summary.totalItems }} barang dibeli
                </template>
              </span>
              <span v-if="summary.pricedItemsCount > 0" class="progress-block__price">
                {{ formatRupiah(summary.estimatedTotalRp) }}
              </span>
            </div>
            <div
              class="progress-track"
              role="progressbar"
              :aria-label="`Kemajuan ${summary.list.title}`"
              :aria-valuemin="0"
              :aria-valuemax="summary.totalItems || 1"
              :aria-valuenow="summary.checkedItems"
            >
              <div
                class="progress-fill"
                :style="{ width: `${progressPercent(summary)}%` }"
              />
            </div>
          </div>

          <div class="shopping-card__footer">
            <span
              v-if="summary.pendingRestockFoodCount > 0"
              class="restock-hint"
            >
              <Refrigerator :size="15" aria-hidden="true" />
              <span>{{ summary.pendingRestockFoodCount }} bahan siap masuk kulkas</span>
            </span>
            <span v-else class="shopping-card__cta" aria-hidden="true">
              Buka daftar
              <ArrowRight :size="15" aria-hidden="true" />
            </span>
          </div>
        </li>
      </ul>
    </template>

    <ShoppingListFormModal
      :open="createModalOpen"
      :saving="savingList"
      @close="createModalOpen = false"
      @submit="handleCreateList"
    />
  </div>
</template>

<style scoped>
.shopping-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.shopping-hero {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.shopping-hero__text h1 {
  font-size: var(--text-2xl);
  letter-spacing: -0.03em;
}

.shopping-hero__text p {
  margin-top: var(--space-2);
  max-width: 40rem;
  color: var(--color-text-muted);
}

.shopping-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.summary-strip {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--tone-butter);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.summary-stat {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
}

.summary-stat__label {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.summary-stat__value {
  font-family: var(--font-heading);
  font-size: var(--text-lg);
  color: var(--color-heading);
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-4);
  font: 700 var(--text-sm) / 1.2 var(--font-body);
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  transition: background-color var(--duration-fast), color var(--duration-fast), border-color var(--duration-fast);
}

.filter-pill:hover {
  color: var(--color-heading);
  background: var(--color-surface-muted);
}

.filter-pill.is-active {
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
}

.lists-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

.shopping-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  transition: border-color var(--duration-fast), box-shadow var(--duration-fast), transform var(--duration-fast);
}

.shopping-card.is-completed {
  background: var(--color-surface-muted);
}

/* Seluruh permukaan kartu mengarah ke halaman detail daftar */
.shopping-card__link {
  display: inline-flex;
  align-items: center;
  min-height: var(--touch-target);
}

.shopping-card__link::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.shopping-card:has(.shopping-card__link:hover) {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-md);
  transform: translateY(-1px);
}

.shopping-card:has(.shopping-card__link:active) {
  box-shadow: none;
  transform: translateY(1px);
}

.shopping-card__link:focus-visible {
  outline: none;
}

.shopping-card__link:focus-visible::after {
  outline: 3px solid var(--color-focus);
  outline-offset: 2px;
  border-radius: var(--radius-lg);
}

.shopping-card__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.shopping-card__heading {
  min-width: 0;
}

.shopping-card__heading h2 {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.shopping-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-top: var(--space-1);
}

.meta-item {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-text-muted);
}

.shopping-card__notes {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.progress-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.progress-block__labels {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.progress-block__price {
  font-weight: 700;
  color: var(--color-heading);
}

.progress-track {
  width: 100%;
  height: 0.5rem;
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--color-primary);
  border-radius: var(--radius-pill);
  transition: width var(--duration-fast) ease;
}

.shopping-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-top: auto;
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
  font-size: var(--text-xs);
  font-weight: 700;
}

.restock-hint {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  color: var(--color-success);
}

.shopping-card__cta {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  color: var(--color-primary-strong);
}

@media (min-width: 640px) {
  .shopping-hero {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
  }

  .summary-strip {
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: var(--space-5);
    padding: var(--space-5);
  }

  .summary-stat {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
  }

  .lists-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 960px) {
  .shopping-page {
    gap: var(--space-6);
  }

  .shopping-card {
    padding: var(--space-6);
  }
}
</style>
