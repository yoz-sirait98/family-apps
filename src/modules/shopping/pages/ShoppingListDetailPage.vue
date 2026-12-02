<script setup lang="ts">
import { computed, onMounted, reactive, ref, useId, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ListPlus,
  MapPin,
  Pencil,
  Plus,
  Refrigerator,
  RotateCcw,
  ShoppingBasket,
  Trash2,
  User
} from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import FormField from '@/components/common/FormField.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import RestockToPantryModal from '@/modules/shopping/components/RestockToPantryModal.vue'
import ShoppingItemEditModal from '@/modules/shopping/components/ShoppingItemEditModal.vue'
import ShoppingListFormModal from '@/modules/shopping/components/ShoppingListFormModal.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import {
  canItemRestockToPantry,
  formatItemQuantityLabel,
  formatRupiah,
  groupShoppingItemsByCategory,
  inferShoppingCategoryFromName,
  parseBulkShoppingItems,
  parseOptionalQuantityInput,
  parseOptionalRupiahInput,
  summarizeShoppingList
} from '@/modules/shopping/services/shoppingService'
import { useShoppingStore } from '@/modules/shopping/stores/shopping'
import {
  SHOPPING_CATEGORIES,
  type RestockShoppingItemInput,
  type SaveShoppingItemInput,
  type SaveShoppingListInput,
  type ShoppingCategory,
  type ShoppingItem,
  type ShoppingList
} from '@/modules/shopping/types/shopping'
import { formatMediumDate } from '@/utils/date'

const COMMON_UNITS = [
  'kg',
  'gram',
  'liter',
  'ml',
  'buah',
  'butir',
  'ikat',
  'bungkus',
  'pak',
  'botol',
  'kaleng',
  'kotak',
  'papan',
  'potong'
] as const

const route = useRoute()
const router = useRouter()
const householdStore = useHouseholdStore()
const shoppingStore = useShoppingStore()
const toast = useToast()

const quickUnitListId = useId()
const memberFilterSelectId = useId()

const loadingDetail = ref(true)
const detailError = ref<string | null>(null)
const currentList = ref<ShoppingList | null>(null)

// Quick add state
const addMode = ref<'single' | 'bulk'>('single')
const categoryTouchedManually = ref(false)
const quickAdding = ref(false)
const quickError = ref<string | null>(null)
const quickForm = reactive<{
  name: string
  category: ShoppingCategory
  quantity: string
  unit: string
  estimatedPrice: string
  assignedMemberId: string
  notes: string
}>({
  name: '',
  category: 'lainnya',
  quantity: '',
  unit: '',
  estimatedPrice: '',
  assignedMemberId: '',
  notes: ''
})

const bulkText = ref('')
const bulkAdding = ref(false)

// Filter & item interaction state
const itemFilter = ref<'all' | 'unchecked' | 'checked'>('all')
const memberFilter = ref<string>('all')
const busyItemIds = ref<Set<string>>(new Set())

// Modals & dialogs
const editListOpen = ref(false)
const savingListMeta = ref(false)
const togglingListStatus = ref(false)
const confirmDeleteListOpen = ref(false)
const deletingList = ref(false)
const confirmClearCheckedOpen = ref(false)
const clearingChecked = ref(false)

const editingItem = ref<ShoppingItem | null>(null)
const savingItemEdit = ref(false)
const deletingItemTarget = ref<ShoppingItem | null>(null)
const deletingSingleItem = ref(false)

const restockModalOpen = ref(false)
const restockSaving = ref(false)

const listId = computed(() => String(route.params.id ?? '').trim())

const allItems = computed<ShoppingItem[]>(() =>
  listId.value ? shoppingStore.itemsForList(listId.value) : []
)

const summary = computed(() =>
  currentList.value ? summarizeShoppingList(currentList.value, allItems.value) : null
)

const pendingRestockItems = computed(() =>
  allItems.value.filter((item) => canItemRestockToPantry(item))
)

const memberMap = computed(() => {
  const map = new Map<string, string>()
  for (const m of householdStore.members) {
    map.set(m.id, m.displayName)
  }
  return map
})

const assignedMembersInList = computed(() => {
  const ids = new Set<string>()
  for (const item of allItems.value) {
    if (item.assignedMemberId) ids.add(item.assignedMemberId)
  }
  return Array.from(ids).map((id) => ({
    id,
    name: memberMap.value.get(id) ?? 'Anggota'
  }))
})

const filteredItems = computed(() =>
  allItems.value.filter((item) => {
    if (itemFilter.value === 'unchecked' && item.isChecked) return false
    if (itemFilter.value === 'checked' && !item.isChecked) return false
    if (memberFilter.value !== 'all' && item.assignedMemberId !== memberFilter.value) {
      return false
    }
    return true
  })
)

const uncheckedFilteredGroups = computed(() =>
  groupShoppingItemsByCategory(filteredItems.value.filter((item) => !item.isChecked))
)

const checkedFilteredItems = computed(() =>
  filteredItems.value.filter((item) => item.isChecked)
)

const parsedBulkPreview = computed(() => parseBulkShoppingItems(bulkText.value))

watch(
  () => quickForm.name,
  (nextName) => {
    if (!categoryTouchedManually.value) {
      quickForm.category = inferShoppingCategoryFromName(nextName)
    }
  }
)

async function loadPage(): Promise<void> {
  const id = listId.value
  if (!id) {
    currentList.value = null
    loadingDetail.value = false
    return
  }

  if (!householdStore.family?.id) {
    return
  }

  loadingDetail.value = true
  detailError.value = null
  try {
    const detail = await shoppingStore.loadListDetail(id)
    currentList.value = detail
  } catch (err) {
    detailError.value = err instanceof Error ? err.message : 'Gagal memuat daftar belanja.'
  } finally {
    loadingDetail.value = false
  }
}

onMounted(() => {
  void loadPage()
})

watch(
  () => [listId.value, householdStore.family?.id] as const,
  ([id, familyId]) => {
    if (id && familyId) {
      void loadPage()
    }
  }
)

function resetQuickForm(): void {
  quickForm.name = ''
  quickForm.category = 'lainnya'
  quickForm.quantity = ''
  quickForm.unit = ''
  quickForm.estimatedPrice = ''
  quickForm.assignedMemberId = ''
  quickForm.notes = ''
  categoryTouchedManually.value = false
  quickError.value = null
}

async function handleQuickAdd(): Promise<void> {
  if (!currentList.value) return
  const cleanName = quickForm.name.trim()
  if (!cleanName) {
    quickError.value = 'Nama barang wajib diisi.'
    return
  }

  let qty: number | null
  let price: number | null
  try {
    qty = parseOptionalQuantityInput(quickForm.quantity)
    price = parseOptionalRupiahInput(quickForm.estimatedPrice)
  } catch (err) {
    quickError.value = err instanceof Error ? err.message : 'Periksa kembali jumlah atau harga.'
    return
  }

  quickAdding.value = true
  quickError.value = null
  try {
    await shoppingStore.addItemsToList(currentList.value.id, [
      {
        name: cleanName,
        category: quickForm.category,
        quantity: qty,
        unit: quickForm.unit.trim() || null,
        estimatedPrice: price,
        assignedMemberId: quickForm.assignedMemberId || null,
        notes: quickForm.notes.trim() || null
      }
    ])
    toast.success(`"${cleanName}" masuk ke daftar.`)
    resetQuickForm()
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menambahkan barang.')
  } finally {
    quickAdding.value = false
  }
}

async function handleBulkAdd(): Promise<void> {
  if (!currentList.value) return
  const items = parsedBulkPreview.value
  if (items.length === 0) {
    toast.error('Tulis minimal satu baris barang terlebih dahulu.')
    return
  }

  bulkAdding.value = true
  try {
    await shoppingStore.addItemsToList(currentList.value.id, items)
    toast.success(`${items.length} barang ditambahkan ke daftar.`)
    bulkText.value = ''
    addMode.value = 'single'
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan daftar barang.')
  } finally {
    bulkAdding.value = false
  }
}

async function handleToggleItem(item: ShoppingItem): Promise<void> {
  if (!currentList.value || busyItemIds.value.has(item.id)) return
  const nextBusy = new Set(busyItemIds.value)
  nextBusy.add(item.id)
  busyItemIds.value = nextBusy

  try {
    await shoppingStore.toggleItemChecked(currentList.value.id, item.id, !item.isChecked)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal mengubah status barang.')
  } finally {
    const updatedBusy = new Set(busyItemIds.value)
    updatedBusy.delete(item.id)
    busyItemIds.value = updatedBusy
  }
}

async function handleSaveItemEdit(payload: SaveShoppingItemInput): Promise<void> {
  if (!currentList.value || !editingItem.value) return
  savingItemEdit.value = true
  try {
    await shoppingStore.updateItem(currentList.value.id, editingItem.value.id, payload)
    toast.success('Rincian barang diperbarui.')
    editingItem.value = null
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memperbarui barang.')
  } finally {
    savingItemEdit.value = false
  }
}

async function handleConfirmDeleteSingleItem(): Promise<void> {
  if (!currentList.value || !deletingItemTarget.value) return
  deletingSingleItem.value = true
  try {
    const removedName = deletingItemTarget.value.name
    await shoppingStore.deleteItem(currentList.value.id, deletingItemTarget.value.id)
    toast.success(`"${removedName}" dihapus dari daftar.`)
    deletingItemTarget.value = null
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus barang.')
  } finally {
    deletingSingleItem.value = false
  }
}

async function handleUpdateListMeta(payload: SaveShoppingListInput): Promise<void> {
  if (!currentList.value) return
  savingListMeta.value = true
  try {
    const updated = await shoppingStore.updateList(currentList.value.id, payload)
    currentList.value = updated
    editListOpen.value = false
    toast.success('Informasi daftar belanja diperbarui.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memperbarui daftar.')
  } finally {
    savingListMeta.value = false
  }
}

async function handleToggleListCompleted(): Promise<void> {
  if (!currentList.value) return
  const nextStatus = currentList.value.status === 'completed' ? 'active' : 'completed'
  togglingListStatus.value = true
  try {
    const updated = await shoppingStore.setListStatus(currentList.value.id, nextStatus)
    currentList.value = updated
    toast.success(
      nextStatus === 'completed'
        ? 'Daftar belanja ditandai selesai.'
        : 'Daftar belanja dibuka kembali.'
    )
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal mengubah status daftar.')
  } finally {
    togglingListStatus.value = false
  }
}

async function handleConfirmDeleteList(): Promise<void> {
  if (!currentList.value) return
  deletingList.value = true
  try {
    const title = currentList.value.title
    await shoppingStore.deleteList(currentList.value.id)
    confirmDeleteListOpen.value = false
    toast.success(`Daftar "${title}" dihapus.`)
    await router.push({ name: 'shopping' })
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus daftar belanja.')
  } finally {
    deletingList.value = false
  }
}

async function handleConfirmClearChecked(): Promise<void> {
  if (!currentList.value) return
  clearingChecked.value = true
  try {
    await shoppingStore.clearCheckedItems(currentList.value.id)
    confirmClearCheckedOpen.value = false
    toast.success('Barang yang sudah dicentang dibersihkan.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal membersihkan barang.')
  } finally {
    clearingChecked.value = false
  }
}

async function handleRestockSubmit(entries: RestockShoppingItemInput[]): Promise<void> {
  if (!currentList.value) return
  restockSaving.value = true
  try {
    const insertedCount = await shoppingStore.restockItemsToPantry(currentList.value.id, entries)
    restockModalOpen.value = false
    if (insertedCount > 0) {
      toast.success(`${insertedCount} bahan berhasil dipindahkan ke Stok Kulkas.`)
    } else {
      toast.success('Semua bahan terpilih sudah tercatat di Stok Kulkas.')
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memindahkan bahan ke kulkas.')
  } finally {
    restockSaving.value = false
  }
}
</script>

<template>
  <div class="detail-page">
    <nav class="back-bar" aria-label="Navigasi kembali">
      <RouterLink :to="{ name: 'shopping' }" class="text-link">
        <ArrowLeft :size="18" aria-hidden="true" />
        <span>Semua daftar belanja</span>
      </RouterLink>
    </nav>

    <LoadingState v-if="loadingDetail" message="Memuat isi daftar belanja..." />

    <ErrorState
      v-else-if="detailError"
      title="Daftar belanja gagal dimuat"
      :message="detailError"
      retry-label="Coba lagi"
      @retry="loadPage"
    />

    <EmptyState
      v-else-if="!currentList"
      title="Daftar belanja tidak ditemukan"
      message="Daftar ini mungkin sudah dihapus atau berasal dari tautan lama."
      :icon="ShoppingBasket"
    >
      <RouterLink :to="{ name: 'shopping' }" class="btn-app btn-app--primary">
        Kembali ke Daftar Belanja
      </RouterLink>
    </EmptyState>

    <template v-else>
      <header class="list-header">
        <div class="list-header__info">
          <div class="list-header__badges">
            <span
              class="status-pill"
              :class="currentList.status === 'completed' ? 'status-pill--success' : ''"
            >
              {{ currentList.status === 'completed' ? 'Selesai' : 'Aktif' }}
            </span>
            <span v-if="currentList.storeName" class="meta-chip">
              <MapPin :size="14" aria-hidden="true" />
              <span>{{ currentList.storeName }}</span>
            </span>
            <span v-if="currentList.plannedFor" class="meta-chip">
              <Calendar :size="14" aria-hidden="true" />
              <span>{{ formatMediumDate(currentList.plannedFor) }}</span>
            </span>
          </div>

          <h1>{{ currentList.title }}</h1>
          <p v-if="currentList.notes" class="list-header__notes">{{ currentList.notes }}</p>
        </div>

        <div class="list-header__actions">
          <button
            type="button"
            class="btn-app btn-app--ghost btn-app--sm"
            @click="editListOpen = true"
          >
            <Pencil :size="16" aria-hidden="true" />
            <span>Ubah info</span>
          </button>

          <button
            type="button"
            class="btn-app btn-app--sm"
            :class="currentList.status === 'completed' ? 'btn-app--ghost' : 'btn-app--soft'"
            :disabled="togglingListStatus"
            @click="handleToggleListCompleted"
          >
            <RotateCcw v-if="currentList.status === 'completed'" :size="16" aria-hidden="true" />
            <CheckCircle2 v-else :size="16" aria-hidden="true" />
            <span>{{ currentList.status === 'completed' ? 'Buka kembali' : 'Tandai selesai' }}</span>
          </button>

          <button
            type="button"
            class="btn-app btn-app--ghost btn-app--sm btn-danger-outline"
            @click="confirmDeleteListOpen = true"
          >
            <Trash2 :size="16" aria-hidden="true" />
            <span>Hapus daftar</span>
          </button>
        </div>
      </header>

      <section
        v-if="summary && summary.totalItems > 0"
        class="metrics-band"
        aria-label="Ringkasan kemajuan dan perkiraan biaya"
      >
        <div class="metrics-band__item">
          <span class="metrics-band__label">Kemajuan belanja</span>
          <strong>{{ summary.checkedItems }} dari {{ summary.totalItems }} barang di keranjang</strong>
          <span class="metrics-band__sub">{{ summary.uncheckedItems }} barang belum dibeli</span>
        </div>

        <div v-if="summary.pricedItemsCount > 0" class="metrics-band__item">
          <span class="metrics-band__label">Perkiraan total daftar</span>
          <strong>{{ formatRupiah(summary.estimatedTotalRp) }}</strong>
          <span class="metrics-band__sub">
            Sudah dicentang {{ formatRupiah(summary.checkedTotalRp) }}<template v-if="summary.unpricedItemsCount > 0"> · {{ summary.unpricedItemsCount }} barang tanpa harga</template>
          </span>
        </div>
      </section>

      <aside
        v-if="pendingRestockItems.length > 0"
        class="restock-banner"
        aria-label="Pemindahan ke stok kulkas"
      >
        <span class="restock-banner__icon" aria-hidden="true">
          <Refrigerator :size="20" aria-hidden="true" />
        </span>
        <div class="restock-banner__body">
          <strong>{{ pendingRestockItems.length }} bahan makanan siap disimpan ke Stok Kulkas</strong>
          <p>Pindahkan bahan yang sudah dibeli agar tanggal kadaluarsa terpantau tanpa ketik ulang.</p>
        </div>
        <button
          type="button"
          class="btn-app btn-app--primary btn-app--sm"
          @click="restockModalOpen = true"
        >
          <Refrigerator :size="16" aria-hidden="true" />
          <span>Masukkan ke Kulkas</span>
        </button>
      </aside>

      <section
        v-if="currentList.status === 'active'"
        class="composer-card card-surface"
        aria-labelledby="add-item-heading"
      >
        <div class="composer-card__top">
          <h2 id="add-item-heading">Tambah barang</h2>
          <div class="mode-switch" role="group" aria-label="Cara menambahkan barang">
            <button
              type="button"
              class="mode-btn"
              :class="{ 'is-active': addMode === 'single' }"
              :aria-pressed="addMode === 'single'"
              @click="addMode = 'single'"
            >
              <Plus :size="15" aria-hidden="true" />
              <span>Satu per satu</span>
            </button>
            <button
              type="button"
              class="mode-btn"
              :class="{ 'is-active': addMode === 'bulk' }"
              :aria-pressed="addMode === 'bulk'"
              @click="addMode = 'bulk'"
            >
              <ListPlus :size="15" aria-hidden="true" />
              <span>Tempel daftar</span>
            </button>
          </div>
        </div>

        <form v-if="addMode === 'single'" class="quick-form" @submit.prevent="handleQuickAdd">
          <p v-if="quickError" class="quick-form__error" role="alert">{{ quickError }}</p>

          <div class="quick-form__primary">
            <FormField label="Nama barang" required class="quick-form__name">
              <template #default="{ id }">
                <input
                  :id="id"
                  v-model="quickForm.name"
                  type="text"
                  class="field-input"
                  placeholder="Contoh: Ayam potong, Bayam, Sabun cuci piring"
                  maxlength="120"
                  :disabled="quickAdding"
                />
              </template>
            </FormField>

            <FormField label="Jumlah" class="quick-form__qty">
              <template #default="{ id }">
                <input
                  :id="id"
                  v-model="quickForm.quantity"
                  type="text"
                  inputmode="decimal"
                  class="field-input"
                  placeholder="1"
                  :disabled="quickAdding"
                />
              </template>
            </FormField>

            <FormField label="Satuan" class="quick-form__unit">
              <template #default="{ id }">
                <input
                  :id="id"
                  v-model="quickForm.unit"
                  type="text"
                  :list="quickUnitListId"
                  class="field-input"
                  placeholder="kg / ikat"
                  maxlength="32"
                  :disabled="quickAdding"
                />
                <datalist :id="quickUnitListId">
                  <option v-for="u in COMMON_UNITS" :key="u" :value="u" />
                </datalist>
              </template>
            </FormField>

            <FormField label="Lorong" class="quick-form__cat">
              <template #default="{ id }">
                <select
                  :id="id"
                  v-model="quickForm.category"
                  class="field-input"
                  :disabled="quickAdding"
                  @change="categoryTouchedManually = true"
                >
                  <option v-for="cat in SHOPPING_CATEGORIES" :key="cat.value" :value="cat.value">
                    {{ cat.label }}
                  </option>
                </select>
              </template>
            </FormField>
          </div>

          <details class="quick-form__extras">
            <summary>Rincian opsional (harga Rp, titip anggota, catatan)</summary>
            <div class="quick-form__extras-grid">
              <FormField label="Perkiraan harga baris ini (Rp)">
                <template #default="{ id }">
                  <input
                    :id="id"
                    v-model="quickForm.estimatedPrice"
                    type="text"
                    inputmode="numeric"
                    class="field-input"
                    placeholder="Contoh: 35000"
                    :disabled="quickAdding"
                  />
                </template>
              </FormField>

              <FormField
                v-if="householdStore.activeMembers.length > 0"
                label="Titip ke anggota"
              >
                <template #default="{ id }">
                  <select
                    :id="id"
                    v-model="quickForm.assignedMemberId"
                    class="field-input"
                    :disabled="quickAdding"
                  >
                    <option value="">Siapa saja</option>
                    <option
                      v-for="member in householdStore.activeMembers"
                      :key="member.id"
                      :value="member.id"
                    >
                      {{ member.displayName }}
                    </option>
                  </select>
                </template>
              </FormField>

              <FormField label="Catatan singkat">
                <template #default="{ id }">
                  <input
                    :id="id"
                    v-model="quickForm.notes"
                    type="text"
                    class="field-input"
                    placeholder="Contoh: potong 8 bagian"
                    maxlength="180"
                    :disabled="quickAdding"
                  />
                </template>
              </FormField>
            </div>
          </details>

          <div class="quick-form__submit">
            <button type="submit" class="btn-app btn-app--primary" :disabled="quickAdding">
              <Plus :size="18" aria-hidden="true" />
              <span>{{ quickAdding ? 'Menambahkan...' : 'Tambah ke daftar' }}</span>
            </button>
          </div>
        </form>

        <form v-else class="bulk-form" @submit.prevent="handleBulkAdd">
          <FormField
            label="Satu barang per baris"
            hint="Format takaran dan nama dikenali otomatis, misalnya '2 kg beras' atau 'Telur ayam 10 butir'."
          >
            <template #default="{ id, describedBy }">
              <textarea
                :id="id"
                v-model="bulkText"
                rows="4"
                class="field-input"
                placeholder="1 kg beras&#10;10 butir telur ayam&#10;2 ikat bayam&#10;Sabun cuci piring"
                :aria-describedby="describedBy"
                :disabled="bulkAdding"
              />
            </template>
          </FormField>

          <div class="bulk-form__footer">
            <span class="bulk-form__count">
              {{ parsedBulkPreview.length }} barang terdeteksi
            </span>
            <button
              type="submit"
              class="btn-app btn-app--primary"
              :disabled="bulkAdding || parsedBulkPreview.length === 0"
            >
              <ListPlus :size="18" aria-hidden="true" />
              <span>{{ bulkAdding ? 'Menyimpan...' : `Simpan ${parsedBulkPreview.length} barang` }}</span>
            </button>
          </div>
        </form>
      </section>

      <section class="items-section" aria-labelledby="checklist-heading">
        <div class="items-toolbar">
          <h2 id="checklist-heading" class="sr-only">Daftar barang belanja</h2>

          <div class="filter-pills" role="group" aria-label="Filter status barang">
            <button
              type="button"
              class="filter-chip"
              :class="{ 'is-active': itemFilter === 'all' }"
              :aria-pressed="itemFilter === 'all'"
              @click="itemFilter = 'all'"
            >
              Semua ({{ allItems.length }})
            </button>
            <button
              type="button"
              class="filter-chip"
              :class="{ 'is-active': itemFilter === 'unchecked' }"
              :aria-pressed="itemFilter === 'unchecked'"
              @click="itemFilter = 'unchecked'"
            >
              Belum ({{ summary?.uncheckedItems ?? 0 }})
            </button>
            <button
              type="button"
              class="filter-chip"
              :class="{ 'is-active': itemFilter === 'checked' }"
              :aria-pressed="itemFilter === 'checked'"
              @click="itemFilter = 'checked'"
            >
              Sudah ({{ summary?.checkedItems ?? 0 }})
            </button>
          </div>

          <div class="items-toolbar__right">
            <div v-if="assignedMembersInList.length > 0" class="member-filter">
              <label :for="memberFilterSelectId">Titipan:</label>
              <select :id="memberFilterSelectId" v-model="memberFilter" class="member-filter__select">
                <option value="all">Semua anggota</option>
                <option v-for="m in assignedMembersInList" :key="m.id" :value="m.id">
                  {{ m.name }}
                </option>
              </select>
            </div>

            <button
              v-if="(summary?.checkedItems ?? 0) > 0"
              type="button"
              class="btn-app btn-app--ghost btn-app--sm"
              @click="confirmClearCheckedOpen = true"
            >
              <Trash2 :size="15" aria-hidden="true" />
              <span>Hapus yang dicentang</span>
            </button>
          </div>
        </div>

        <EmptyState
          v-if="allItems.length === 0"
          title="Daftar belanja masih kosong"
          message="Tambahkan barang lewat formulir di atas, tempel daftar dari percakapan, atau kirim bahan dari halaman Resep."
          :icon="ShoppingBasket"
        />

        <EmptyState
          v-else-if="filteredItems.length === 0"
          title="Tidak ada barang pada filter ini"
          message="Ubah filter status atau anggota untuk melihat barang lainnya di daftar ini."
          :icon="ShoppingBasket"
        >
          <button
            type="button"
            class="btn-app btn-app--ghost"
            @click="itemFilter = 'all'; memberFilter = 'all'"
          >
            Tampilkan semua barang
          </button>
        </EmptyState>

        <div v-else class="aisle-stack">
          <section
            v-for="group in uncheckedFilteredGroups"
            :key="group.category"
            class="aisle-group"
            :aria-labelledby="`aisle-${group.category}`"
          >
            <div class="aisle-group__header">
              <h3 :id="`aisle-${group.category}`">{{ group.label }}</h3>
              <span class="aisle-group__count">{{ group.items.length }}</span>
            </div>

            <ul class="item-list">
              <li v-for="item in group.items" :key="item.id" class="item-row">
                <button
                  type="button"
                  class="check-toggle"
                  role="checkbox"
                  :aria-checked="item.isChecked"
                  :aria-label="`Tandai ${item.name} sudah dibeli`"
                  :disabled="busyItemIds.has(item.id)"
                  @click="handleToggleItem(item)"
                >
                  <span class="check-box" aria-hidden="true">
                    <Check v-if="item.isChecked" :size="16" aria-hidden="true" />
                  </span>
                </button>

                <div class="item-row__body">
                  <div class="item-row__main">
                    <span class="item-row__name">{{ item.name }}</span>
                    <span v-if="formatItemQuantityLabel(item)" class="qty-badge">
                      {{ formatItemQuantityLabel(item) }}
                    </span>
                    <span v-if="item.estimatedPrice" class="price-tag">
                      {{ formatRupiah(item.estimatedPrice) }}
                    </span>
                  </div>

                  <div
                    v-if="item.notes || item.assignedMemberId || item.sourceRecipeId"
                    class="item-row__sub"
                  >
                    <span v-if="item.assignedMemberId" class="sub-tag">
                      <User :size="12" aria-hidden="true" />
                      <span>{{ memberMap.get(item.assignedMemberId) ?? 'Anggota' }}</span>
                    </span>
                    <span v-if="item.sourceRecipeId" class="sub-tag">Dari resep</span>
                    <span v-if="item.notes" class="item-row__notes">{{ item.notes }}</span>
                  </div>
                </div>

                <div class="item-row__actions">
                  <button
                    type="button"
                    class="icon-action"
                    :aria-label="`Ubah ${item.name}`"
                    @click="editingItem = item"
                  >
                    <Pencil :size="17" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="icon-action icon-action--danger"
                    :aria-label="`Hapus ${item.name}`"
                    @click="deletingItemTarget = item"
                  >
                    <Trash2 :size="17" aria-hidden="true" />
                  </button>
                </div>
              </li>
            </ul>
          </section>

          <section
            v-if="checkedFilteredItems.length > 0"
            class="aisle-group aisle-group--done"
            aria-labelledby="aisle-checked-heading"
          >
            <div class="aisle-group__header">
              <h3 id="aisle-checked-heading">Sudah di keranjang</h3>
              <span class="aisle-group__count">{{ checkedFilteredItems.length }}</span>
            </div>

            <ul class="item-list">
              <li
                v-for="item in checkedFilteredItems"
                :key="item.id"
                class="item-row is-checked"
              >
                <button
                  type="button"
                  class="check-toggle is-checked"
                  role="checkbox"
                  :aria-checked="item.isChecked"
                  :aria-label="`Batalkan centang ${item.name}`"
                  :disabled="busyItemIds.has(item.id)"
                  @click="handleToggleItem(item)"
                >
                  <span class="check-box" aria-hidden="true">
                    <Check :size="16" aria-hidden="true" />
                  </span>
                </button>

                <div class="item-row__body">
                  <div class="item-row__main">
                    <span class="item-row__name">{{ item.name }}</span>
                    <span v-if="formatItemQuantityLabel(item)" class="qty-badge">
                      {{ formatItemQuantityLabel(item) }}
                    </span>
                    <span v-if="item.estimatedPrice" class="price-tag">
                      {{ formatRupiah(item.estimatedPrice) }}
                    </span>
                    <span
                      v-if="item.restockedAt"
                      class="status-pill status-pill--success"
                    >
                      Sudah di kulkas
                    </span>
                  </div>
                </div>

                <div class="item-row__actions">
                  <button
                    type="button"
                    class="icon-action"
                    :aria-label="`Ubah ${item.name}`"
                    @click="editingItem = item"
                  >
                    <Pencil :size="17" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="icon-action icon-action--danger"
                    :aria-label="`Hapus ${item.name}`"
                    @click="deletingItemTarget = item"
                  >
                    <Trash2 :size="17" aria-hidden="true" />
                  </button>
                </div>
              </li>
            </ul>
          </section>
        </div>
      </section>
    </template>

    <ShoppingListFormModal
      :open="editListOpen"
      :initial="currentList"
      :saving="savingListMeta"
      @close="editListOpen = false"
      @submit="handleUpdateListMeta"
    />

    <ShoppingItemEditModal
      :open="Boolean(editingItem)"
      :item="editingItem"
      :members="householdStore.members"
      :saving="savingItemEdit"
      @close="editingItem = null"
      @submit="handleSaveItemEdit"
    />

    <RestockToPantryModal
      :open="restockModalOpen"
      :items="pendingRestockItems"
      :saving="restockSaving"
      @close="restockModalOpen = false"
      @submit="handleRestockSubmit"
    />

    <ConfirmDialog
      :open="confirmDeleteListOpen"
      title="Hapus daftar belanja ini?"
      :message="`Daftar '${currentList?.title ?? ''}' beserta seluruh barang di dalamnya akan dihapus permanen.`"
      confirm-label="Ya, hapus daftar"
      danger
      :busy="deletingList"
      @cancel="confirmDeleteListOpen = false"
      @confirm="handleConfirmDeleteList"
    />

    <ConfirmDialog
      :open="confirmClearCheckedOpen"
      title="Bersihkan barang yang dicentang?"
      message="Semua barang yang sudah ditandai di keranjang akan dihapus dari daftar ini."
      confirm-label="Ya, bersihkan"
      danger
      :busy="clearingChecked"
      @cancel="confirmClearCheckedOpen = false"
      @confirm="handleConfirmClearChecked"
    />

    <ConfirmDialog
      :open="Boolean(deletingItemTarget)"
      title="Hapus barang ini?"
      :message="`Hapus '${deletingItemTarget?.name ?? ''}' dari daftar belanja?`"
      confirm-label="Hapus barang"
      danger
      :busy="deletingSingleItem"
      @cancel="deletingItemTarget = null"
      @confirm="handleConfirmDeleteSingleItem"
    />
  </div>
</template>

<style scoped>
.detail-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.back-bar {
  display: flex;
  align-items: center;
}

.list-header {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.list-header__badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.meta-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.list-header__info h1 {
  font-size: var(--text-2xl);
  letter-spacing: -0.03em;
}

.list-header__notes {
  margin-top: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.list-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.btn-danger-outline {
  color: var(--color-danger-strong);
  border-color: var(--color-danger);
}

.btn-danger-outline:hover:not(:disabled) {
  color: var(--color-on-primary);
  background: var(--color-danger);
  border-color: var(--color-danger);
}

.metrics-band {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--tone-butter);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.metrics-band__item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.metrics-band__label {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.metrics-band__item strong {
  font-family: var(--font-heading);
  font-size: var(--text-base);
  color: var(--color-heading);
}

.metrics-band__sub {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.restock-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--tone-mint);
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-lg);
}

.restock-banner__icon {
  display: inline-grid;
  flex: 0 0 2.5rem;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  color: var(--color-primary-strong);
  background: var(--color-surface);
  border-radius: var(--radius-md);
}

.restock-banner__body {
  flex: 1 1 14rem;
  min-width: 0;
}

.restock-banner__body p {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.composer-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.composer-card__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.composer-card__top h2 {
  font-size: var(--text-lg);
}

.mode-switch {
  display: inline-flex;
  gap: var(--space-1);
  padding: var(--space-1);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.mode-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--touch-target);
  padding: var(--space-1) var(--space-3);
  font: 700 var(--text-xs) / 1.2 var(--font-body);
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
  border-radius: var(--radius-sm);
}

.mode-btn.is-active {
  color: var(--color-primary-strong);
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
}

.quick-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.quick-form__error {
  padding: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
}

.quick-form__primary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
}

.quick-form__name,
.quick-form__cat {
  grid-column: 1 / -1;
}

.quick-form__extras {
  padding: var(--space-3);
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.quick-form__extras summary {
  min-height: var(--touch-target);
  display: flex;
  align-items: center;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.quick-form__extras-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
  margin-top: var(--space-3);
}

.quick-form__submit {
  display: flex;
  justify-content: flex-end;
}

.bulk-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.bulk-form__footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.bulk-form__count {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-text-muted);
}

.items-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.items-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.filter-chip {
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-3);
  font: 700 var(--text-xs) / 1.2 var(--font-body);
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
}

.filter-chip:hover {
  color: var(--color-heading);
  background: var(--color-surface-muted);
}

.filter-chip.is-active {
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.items-toolbar__right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.member-filter {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
}

.member-filter label {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.member-filter__select {
  min-height: var(--touch-target);
  padding: var(--space-1) var(--space-3);
  font: 600 var(--text-xs) / 1.2 var(--font-body);
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-md);
}

.aisle-stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.aisle-group {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.aisle-group__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: 0 var(--space-1);
}

.aisle-group__header h3 {
  font-size: var(--text-base);
}

.aisle-group__count {
  display: inline-grid;
  place-items: center;
  min-width: 1.5rem;
  height: 1.5rem;
  padding: 0 var(--space-2);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-pill);
}

.item-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.item-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.item-row.is-checked {
  background: var(--color-surface-muted);
}

.check-toggle {
  display: inline-grid;
  flex: 0 0 var(--touch-target);
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: var(--radius-md);
}

.check-box {
  display: inline-grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  color: transparent;
  background: var(--color-surface);
  border: 2px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
  transition: background-color var(--duration-fast), border-color var(--duration-fast), color var(--duration-fast);
}

.check-toggle:hover:not(:disabled) .check-box {
  border-color: var(--color-primary);
}

.check-toggle.is-checked .check-box {
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.item-row__body {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.item-row__main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.item-row__name {
  font-weight: 700;
  color: var(--color-heading);
  overflow-wrap: anywhere;
}

.item-row.is-checked .item-row__name {
  text-decoration: line-through;
  color: var(--color-text-muted);
}

.qty-badge {
  padding: 2px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-sm);
}

.price-tag {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-heading);
}

.item-row__sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.sub-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-weight: 700;
  color: var(--color-primary-strong);
}

.item-row__notes {
  overflow-wrap: anywhere;
}

.item-row__actions {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: var(--space-1);
}

.icon-action {
  display: inline-grid;
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  color: var(--color-text-muted);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
}

.icon-action:hover {
  color: var(--color-heading);
  background: var(--color-surface-muted);
  border-color: var(--color-border);
}

.icon-action--danger:hover {
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border-color: var(--color-danger);
}

@media (min-width: 640px) {
  .list-header {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
  }

  .metrics-band {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: var(--space-5);
  }

  .quick-form__primary {
    grid-template-columns: minmax(0, 2fr) 6rem 8rem 11rem;
  }

  .quick-form__name,
  .quick-form__cat {
    grid-column: auto;
  }

  .quick-form__extras-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
