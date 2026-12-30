<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  CalendarCheck,
  Check,
  PackageOpen,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  Trash2
} from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import MakeupFormModal from '@/modules/makeup/components/MakeupFormModal.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import {
  formatMakeupLimitBadge,
  getEffectiveLimit,
  getMakeupUrgency,
  getPaoDeadline
} from '@/modules/makeup/services/makeupService'
import { useMakeupStore } from '@/modules/makeup/stores/makeup'
import {
  MAKEUP_CATEGORIES,
  MAKEUP_CATEGORY_LABELS,
  type MakeupCategory,
  type MakeupItem,
  type SaveMakeupWithPhotoInput
} from '@/modules/makeup/types/makeup'
import { formatMediumDate, getTodayIso } from '@/utils/date'

type StatusTab = 'active' | 'urgent' | 'unopened' | 'history'

const householdStore = useHouseholdStore()
const makeupStore = useMakeupStore()
const toast = useToast()

const statusTab = ref<StatusTab>('active')
const categoryFilter = ref<MakeupCategory | 'all'>('all')
const memberFilter = ref<string>('all')
const searchQuery = ref('')

const modalOpen = ref(false)
const modalStartWithScan = ref(false)
const editingItem = ref<MakeupItem | null>(null)
const savingModal = ref(false)

const deleteTarget = ref<MakeupItem | null>(null)
const deleting = ref(false)
const busyItemId = ref<string | null>(null)

onMounted(() => {
  if (householdStore.family?.id) {
    void makeupStore.ensureLoaded()
  }
})

watch(
  () => householdStore.family?.id,
  (familyId) => {
    if (familyId && !makeupStore.loaded && !makeupStore.loading) {
      void makeupStore.loadAll()
    }
  }
)

const memberMap = computed(() => {
  const map = new Map<string, string>()
  for (const member of householdStore.members) {
    map.set(member.id, member.displayName)
  }
  return map
})

const todayIso = computed(() => getTodayIso())

const baseListForTab = computed(() => {
  switch (statusTab.value) {
    case 'urgent':
      return makeupStore.urgentItems
    case 'unopened':
      return makeupStore.unopenedItems
    case 'history':
      return makeupStore.historyItems
    case 'active':
    default:
      return makeupStore.sortedActiveItems
  }
})

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return baseListForTab.value.filter((item) => {
    if (categoryFilter.value !== 'all' && item.category !== categoryFilter.value) {
      return false
    }
    if (memberFilter.value !== 'all' && item.memberId !== memberFilter.value) {
      return false
    }
    if (q) {
      const hay = [
        item.brand,
        item.productName,
        item.shade ?? '',
        item.batchCode ?? '',
        MAKEUP_CATEGORY_LABELS[item.category],
        item.notes ?? ''
      ]
        .join(' ')
        .toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

function openCreateModal(scanFirst: boolean): void {
  editingItem.value = null
  modalStartWithScan.value = scanFirst
  modalOpen.value = true
}

function openEditModal(item: MakeupItem): void {
  editingItem.value = item
  modalStartWithScan.value = false
  modalOpen.value = true
}

async function handleSaveModal(payload: SaveMakeupWithPhotoInput): Promise<void> {
  savingModal.value = true
  try {
    const targetId = editingItem.value?.id ?? null
    const result = await makeupStore.saveItem(targetId, payload)
    modalOpen.value = false
    if (result.photoUploadError) {
      toast.error(result.photoUploadError)
    } else {
      toast.success(
        targetId
          ? `Catatan "${result.item.brand} ${result.item.productName}" diperbarui.`
          : `"${result.item.brand} ${result.item.productName}" ditambahkan ke koleksi.`
      )
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan catatan makeup.')
  } finally {
    savingModal.value = false
  }
}

async function handleMarkOpenedToday(item: MakeupItem): Promise<void> {
  busyItemId.value = item.id
  try {
    await makeupStore.markOpenedToday(item.id)
    toast.success(`"${item.productName}" ditandai mulai dibuka hari ini.`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memperbarui tanggal buka.')
  } finally {
    busyItemId.value = null
  }
}

async function handleStatusChange(
  item: MakeupItem,
  status: 'active' | 'finished' | 'discarded'
): Promise<void> {
  busyItemId.value = item.id
  try {
    await makeupStore.markStatus(item.id, status)
    if (status === 'finished') {
      toast.success(`"${item.productName}" dipindahkan ke riwayat habis.`)
    } else if (status === 'discarded') {
      toast.success(`"${item.productName}" ditandai dibuang.`)
    } else {
      toast.success(`"${item.productName}" dikembalikan ke daftar aktif.`)
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal mengubah status produk.')
  } finally {
    busyItemId.value = null
  }
}

async function handleConfirmDelete(): Promise<void> {
  if (!deleteTarget.value) return
  deleting.value = true
  const target = deleteTarget.value
  try {
    await makeupStore.removeItem(target)
    deleteTarget.value = null
    toast.success(`"${target.brand} ${target.productName}" dihapus permanen.`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus produk makeup.')
  } finally {
    deleting.value = false
  }
}

function getBadgeClass(item: MakeupItem): string {
  if (item.status === 'finished') return 'status-pill--success'
  if (item.status === 'discarded') return 'status-pill--muted'
  const urgency = getMakeupUrgency(item, todayIso.value)
  if (urgency === 'expired') return 'status-pill--danger'
  if (urgency === 'expiring_soon') return 'status-pill--warning'
  if (urgency === 'safe') return 'status-pill--success'
  return 'status-pill--muted'
}

function getBadgeText(item: MakeupItem): string {
  if (item.status === 'finished') return 'Sudah habis'
  if (item.status === 'discarded') return 'Dibuang'
  return formatMakeupLimitBadge(item, todayIso.value)
}

function getItemPhotoUrl(item: MakeupItem): string | null {
  if (!item.photoPath) return null
  return makeupStore.photoUrls[item.photoPath] ?? null
}
</script>

<template>
  <div class="makeup-page">
    <header class="makeup-hero">
      <div class="makeup-hero__text">
        <h1>Koleksi Makeup &amp; Batas Pakai</h1>
        <p>
          Catat tanggal buka pertama untuk menghitung batas pakai setelah dibuka (PAO seperti 12M) bersama tanggal kedaluwarsa kemasan.
        </p>
      </div>

      <div class="makeup-hero__actions">
        <button
          type="button"
          class="btn-app btn-app--ghost"
          @click="openCreateModal(true)"
        >
          <ScanLine :size="18" aria-hidden="true" />
          <span>Scan Foto AI</span>
        </button>
        <button
          type="button"
          class="btn-app btn-app--primary"
          @click="openCreateModal(false)"
        >
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah Produk</span>
        </button>
      </div>
    </header>

    <LoadingState
      v-if="makeupStore.loading && !makeupStore.loaded"
      message="Memuat koleksi makeup keluarga..."
    />

    <ErrorState
      v-else-if="makeupStore.error"
      title="Koleksi makeup belum bisa dimuat"
      :message="makeupStore.error"
      retry-label="Coba lagi"
      @retry="makeupStore.loadAll"
    />

    <template v-else-if="makeupStore.loaded">
      <section v-if="makeupStore.items.length > 0" class="summary-strip" aria-label="Ringkasan koleksi makeup">
        <div class="summary-stat">
          <span class="summary-stat__label">Aktif</span>
          <strong class="summary-stat__value">{{ makeupStore.activeItems.length }} produk</strong>
        </div>
        <div class="summary-stat">
          <span class="summary-stat__label">Perlu dicek / lewat</span>
          <strong class="summary-stat__value" :class="{ 'is-danger': makeupStore.urgentItems.length > 0 }">
            {{ makeupStore.urgentItems.length }} produk
          </strong>
        </div>
        <div class="summary-stat">
          <span class="summary-stat__label">Belum dibuka</span>
          <strong class="summary-stat__value">{{ makeupStore.unopenedItems.length }} produk</strong>
        </div>
      </section>

      <section v-if="makeupStore.items.length > 0" class="makeup-filters" aria-label="Filter koleksi makeup">
        <div class="tab-row" role="tablist" aria-label="Status koleksi">
          <button
            type="button"
            role="tab"
            :aria-selected="statusTab === 'active'"
            class="tab-btn"
            :class="{ 'is-active': statusTab === 'active' }"
            @click="statusTab = 'active'"
          >
            Aktif ({{ makeupStore.activeItems.length }})
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusTab === 'urgent'"
            class="tab-btn"
            :class="{ 'is-active': statusTab === 'urgent' }"
            @click="statusTab = 'urgent'"
          >
            Perlu Dicek ({{ makeupStore.urgentItems.length }})
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusTab === 'unopened'"
            class="tab-btn"
            :class="{ 'is-active': statusTab === 'unopened' }"
            @click="statusTab = 'unopened'"
          >
            Belum Dibuka ({{ makeupStore.unopenedItems.length }})
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusTab === 'history'"
            class="tab-btn"
            :class="{ 'is-active': statusTab === 'history' }"
            @click="statusTab = 'history'"
          >
            Riwayat ({{ makeupStore.historyItems.length }})
          </button>
        </div>

        <div class="search-controls">
          <div class="search-wrap">
            <Search :size="18" class="search-icon" aria-hidden="true" />
            <input
              v-model="searchQuery"
              type="search"
              class="field-input search-input"
              placeholder="Cari merek, produk, atau shade..."
              aria-label="Cari merek, produk, atau shade"
            />
          </div>

          <select
            v-model="categoryFilter"
            class="field-input filter-select"
            aria-label="Filter kategori produk"
          >
            <option value="all">Semua kategori</option>
            <option v-for="cat in MAKEUP_CATEGORIES" :key="cat.value" :value="cat.value">
              {{ cat.shortLabel }}
            </option>
          </select>

          <select
            v-if="householdStore.activeMembers.length > 1"
            v-model="memberFilter"
            class="field-input filter-select"
            aria-label="Filter pemilik produk"
          >
            <option value="all">Semua anggota</option>
            <option v-for="member in householdStore.activeMembers" :key="member.id" :value="member.id">
              {{ member.displayName }}
            </option>
          </select>
        </div>
      </section>

      <EmptyState
        v-if="makeupStore.items.length === 0"
        title="Belum ada produk makeup tercatat"
        message="Foto kemasan produk agar AI mengisi merek, nama produk, PAO (seperti 12M), dan EXP secara otomatis, lalu sesuaikan sebelum menyimpan."
        :icon="Palette"
      >
        <div class="empty-actions">
          <button type="button" class="btn-app btn-app--primary" @click="openCreateModal(true)">
            <ScanLine :size="18" aria-hidden="true" />
            <span>Scan Foto Produk</span>
          </button>
          <button type="button" class="btn-app btn-app--ghost" @click="openCreateModal(false)">
            <Plus :size="18" aria-hidden="true" />
            <span>Catat Manual</span>
          </button>
        </div>
      </EmptyState>

      <EmptyState
        v-else-if="filteredItems.length === 0"
        title="Tidak ada produk pada filter ini"
        message="Coba ganti kata kunci pencarian atau pilih tab status lain."
        :icon="Search"
      />

      <ul v-else class="makeup-list">
        <li
          v-for="item in filteredItems"
          :key="item.id"
          class="makeup-card"
          :class="`urgency-${item.status === 'active' ? getMakeupUrgency(item, todayIso) : item.status}`"
        >
          <div class="makeup-card__media">
            <img
              v-if="getItemPhotoUrl(item)"
              :src="getItemPhotoUrl(item)!"
              :alt="`Foto ${item.brand} ${item.productName}`"
              width="96"
              height="96"
              loading="lazy"
            />
            <div v-else class="makeup-card__thumb-fallback" aria-hidden="true">
              <Palette :size="24" />
            </div>
          </div>

          <div class="makeup-card__body">
            <div class="makeup-card__top">
              <div class="makeup-card__title-group">
                <p class="makeup-card__brand">{{ item.brand }}</p>
                <h2>{{ item.productName }}</h2>
                <p v-if="item.shade" class="makeup-card__shade">Shade: {{ item.shade }}</p>
              </div>
              <span class="status-pill" :class="getBadgeClass(item)">
                {{ getBadgeText(item) }}
              </span>
            </div>

            <div class="makeup-card__meta">
              <span>{{ MAKEUP_CATEGORY_LABELS[item.category] }}</span>
              <span v-if="item.memberId && memberMap.get(item.memberId)">
                · {{ memberMap.get(item.memberId) }}
              </span>
              <span v-if="item.paoMonths">· PAO {{ item.paoMonths }}M</span>
              <span v-if="item.batchCode">· Batch {{ item.batchCode }}</span>
            </div>

            <dl class="makeup-dates">
              <div>
                <dt>Pertama dibuka</dt>
                <dd>{{ item.openedAt ? formatMediumDate(item.openedAt) : 'Belum dibuka' }}</dd>
              </div>
              <div v-if="getPaoDeadline(item)">
                <dt>Batas PAO ({{ item.paoMonths }}M)</dt>
                <dd>{{ formatMediumDate(getPaoDeadline(item)!) }}</dd>
              </div>
              <div v-if="item.expiresAt">
                <dt>EXP kemasan</dt>
                <dd>{{ formatMediumDate(item.expiresAt) }}</dd>
              </div>
              <div v-if="getEffectiveLimit(item, todayIso)">
                <dt>Batas maksimal pakai</dt>
                <dd class="is-strong">{{ formatMediumDate(getEffectiveLimit(item, todayIso)!.date) }}</dd>
              </div>
            </dl>

            <p v-if="item.notes" class="makeup-card__notes">{{ item.notes }}</p>

            <div class="makeup-card__actions">
              <button
                v-if="item.status === 'active' && !item.openedAt"
                type="button"
                class="btn-app btn-app--soft btn-app--sm"
                :disabled="busyItemId === item.id"
                @click="handleMarkOpenedToday(item)"
              >
                <PackageOpen :size="16" aria-hidden="true" />
                <span>Tandai dibuka hari ini</span>
              </button>

              <button
                type="button"
                class="btn-app btn-app--ghost btn-app--sm"
                :disabled="busyItemId === item.id"
                @click="openEditModal(item)"
              >
                <Pencil :size="16" aria-hidden="true" />
                <span>Ubah</span>
              </button>

              <template v-if="item.status === 'active'">
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  :disabled="busyItemId === item.id"
                  @click="handleStatusChange(item, 'finished')"
                >
                  <Check :size="16" aria-hidden="true" />
                  <span>Habis</span>
                </button>
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  :disabled="busyItemId === item.id"
                  @click="handleStatusChange(item, 'discarded')"
                >
                  <CalendarCheck :size="16" aria-hidden="true" />
                  <span>Buang</span>
                </button>
              </template>

              <button
                v-else
                type="button"
                class="btn-app btn-app--ghost btn-app--sm"
                :disabled="busyItemId === item.id"
                @click="handleStatusChange(item, 'active')"
              >
                <RotateCcw :size="16" aria-hidden="true" />
                <span>Aktifkan lagi</span>
              </button>

              <button
                type="button"
                class="btn-app btn-app--ghost btn-app--sm makeup-btn-danger"
                :disabled="busyItemId === item.id"
                :aria-label="`Hapus ${item.brand} ${item.productName}`"
                @click="deleteTarget = item"
              >
                <Trash2 :size="16" aria-hidden="true" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </li>
      </ul>
    </template>

    <MakeupFormModal
      v-if="householdStore.family"
      :open="modalOpen"
      :family-id="householdStore.family.id"
      :members="householdStore.members"
      :initial="editingItem"
      :existing-photo-url="editingItem ? getItemPhotoUrl(editingItem) : null"
      :start-with-scan="modalStartWithScan"
      :saving="savingModal"
      @close="modalOpen = false"
      @submit="handleSaveModal"
    />

    <ConfirmDialog
      :open="Boolean(deleteTarget)"
      title="Hapus produk makeup?"
      :message="
        deleteTarget
          ? `Catatan '${deleteTarget.brand} ${deleteTarget.productName}' beserta fotonya akan dihapus permanen.`
          : ''
      "
      confirm-label="Ya, hapus"
      danger
      :busy="deleting"
      @confirm="handleConfirmDelete"
      @cancel="deleteTarget = null"
    />
  </div>
</template>

<style scoped>
.makeup-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.makeup-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-3);
}

.makeup-hero__text {
  max-width: 38rem;
}

.makeup-hero h1 {
  font-size: var(--text-2xl);
}

.makeup-hero p {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.makeup-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.summary-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
  gap: var(--space-3);
}

.summary-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.summary-stat__label {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.summary-stat__value {
  font-family: var(--font-heading);
  font-size: var(--text-lg);
  color: var(--color-heading);
}

.summary-stat__value.is-danger {
  color: var(--color-danger);
}

.makeup-filters {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.tab-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.tab-btn {
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-3);
  font-family: var(--font-body);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  transition: background-color var(--duration-fast), border-color var(--duration-fast), color var(--duration-fast);
}

.tab-btn:hover {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
}

.tab-btn.is-active {
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.search-controls {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-2);
}

.search-wrap {
  position: relative;
}

.search-icon {
  position: absolute;
  top: 50%;
  left: var(--space-3);
  color: var(--color-text-muted);
  transform: translateY(-50%);
  pointer-events: none;
}

.search-input {
  padding-left: calc(var(--space-3) + 1.5rem);
}

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
}

.makeup-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.makeup-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

/* Penanda kiri hanya muncul sebagai sinyal status nyata (expired / segera habis) */
.makeup-card.urgency-expired {
  border-left: 4px solid var(--color-danger);
}

.makeup-card.urgency-expiring_soon {
  border-left: 4px solid var(--color-warning-icon);
}

.makeup-card__media {
  flex: none;
  width: 5.5rem;
  height: 5.5rem;
  overflow: hidden;
  background: var(--tone-rose);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.makeup-card__media img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.makeup-card__thumb-fallback {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  color: var(--color-primary-strong);
}

.makeup-card__body {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
}

.makeup-card__top {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
}

.makeup-card__title-group {
  min-width: 0;
}

.makeup-card__brand {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.makeup-card__top h2 {
  margin-top: 2px;
  font-size: var(--text-lg);
}

.makeup-card__shade {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.status-pill--warning {
  color: #665022;
  background: var(--tone-butter);
  border-color: var(--color-warning-icon);
}

.makeup-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.makeup-dates {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
  gap: var(--space-2);
  margin: 0;
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface-muted);
  border-radius: var(--radius-md);
}

.makeup-dates dt {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.makeup-dates dd {
  margin: 2px 0 0;
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-heading);
}

.makeup-dates dd.is-strong {
  font-weight: 700;
}

.makeup-card__notes {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.makeup-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding-top: var(--space-1);
}

.makeup-btn-danger {
  color: var(--color-danger-strong);
  border-color: var(--color-danger);
}

.makeup-btn-danger:hover:not(:disabled) {
  color: var(--color-danger-active);
  background: var(--color-danger-soft);
  border-color: var(--color-danger-strong);
}

@media (min-width: 640px) {
  .search-controls {
    grid-template-columns: minmax(0, 1.5fr) repeat(2, minmax(9rem, 0.8fr));
  }

  .makeup-card {
    flex-direction: row;
    align-items: flex-start;
  }

  .makeup-card__media {
    width: 6rem;
    height: 6rem;
  }
}
</style>
