<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  Camera,
  Check,
  Plus,
  Refrigerator,
  Search,
  ShoppingBasket,
  Sparkles,
  Trash2,
  X
} from 'lucide-vue-next'
import AiActionButton from '@/components/common/AiActionButton.vue'
import AiDraftBanner from '@/components/common/AiDraftBanner.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import KitchenSubNav from '@/modules/recipes/components/KitchenSubNav.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useShoppingStore } from '@/modules/shopping/stores/shopping'
import {
  formatExpiryBadge,
  getExpiryUrgency,
  getTodayIso,
  prepareImageForAiVision,
  type AiVisionImagePayload
} from '@/modules/pantry/services/pantryService'
import { usePantryStore } from '@/modules/pantry/stores/pantry'
import {
  PANTRY_CATEGORIES,
  PANTRY_CATEGORY_LABELS,
  PANTRY_CONDITIONS,
  PANTRY_LOCATIONS,
  PANTRY_LOCATION_LABELS,
  type PantryCategory,
  type PantryCondition,
  type PantryItem,
  type PantryLocation,
  type SavePantryItemInput
} from '@/modules/pantry/types/pantry'
import { recipeAiService } from '@/modules/recipes/services/recipeAiService'
import { isBrowserOffline } from '@/services/aiService'

const householdStore = useHouseholdStore()
const pantryStore = usePantryStore()
const shoppingStore = useShoppingStore()
const toast = useToast()

const searchQuery = ref('')
const locationFilter = ref<PantryLocation | 'all'>('all')
const urgentOnly = ref(false)

// Manual form state
const showManualForm = ref(false)
const manualSaving = ref(false)
const manualName = ref('')
const manualCategory = ref<PantryCategory>('sayur')
const manualLocation = ref<PantryLocation>('fridge')
const manualQuantity = ref('')
const manualUnit = ref('')
const manualExpiresAt = ref('')
const manualCondition = ref<PantryCondition>('fresh')
const manualNotes = ref('')

// AI quick input state
const showAiPanel = ref(false)
const aiInputText = ref('')
const aiImageFileName = ref<string | null>(null)
const aiImagePayload = ref<AiVisionImagePayload | null>(null)
const aiLoading = ref(false)
const aiSavingDrafts = ref(false)
const aiRemainingToday = ref<number | null>(null)
const aiDraftItems = ref<Array<SavePantryItemInput & { selected: boolean }>>([])
const busyItemId = ref<string | null>(null)

const isOffline = computed(() => isBrowserOffline())

onMounted(() => {
  if (householdStore.family?.id) {
    void pantryStore.loadAvailable()
  }
})

watch(
  () => householdStore.family?.id,
  (familyId) => {
    if (familyId && !pantryStore.loaded && !pantryStore.loading) {
      void pantryStore.loadAvailable()
    }
  }
)

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return pantryStore.sortedItems.filter((item) => {
    if (locationFilter.value !== 'all' && item.storageLocation !== locationFilter.value) {
      return false
    }
    if (urgentOnly.value) {
      const urg = getExpiryUrgency(item)
      if (urg !== 'expired' && urg !== 'expiring_soon') return false
    }
    if (q) {
      const hay = `${item.name} ${PANTRY_CATEGORY_LABELS[item.category]} ${item.notes ?? ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

function resetManualForm(): void {
  manualName.value = ''
  manualCategory.value = 'sayur'
  manualLocation.value = 'fridge'
  manualQuantity.value = ''
  manualUnit.value = ''
  manualExpiresAt.value = ''
  manualCondition.value = 'fresh'
  manualNotes.value = ''
}

async function handleManualSubmit(): Promise<void> {
  if (!manualName.value.trim()) {
    toast.error('Nama bahan wajib diisi.')
    return
  }

  const qtyParsed = manualQuantity.value.trim() ? Number(manualQuantity.value) : null
  if (qtyParsed !== null && (Number.isNaN(qtyParsed) || qtyParsed < 0)) {
    toast.error('Jumlah harus berupa angka positif.')
    return
  }

  manualSaving.value = true
  try {
    await pantryStore.addItems([
      {
        name: manualName.value.trim(),
        category: manualCategory.value,
        storageLocation: manualLocation.value,
        quantity: qtyParsed,
        unit: manualUnit.value.trim() || null,
        purchasedAt: getTodayIso(),
        expiresAt: manualExpiresAt.value || null,
        expirySource: manualExpiresAt.value ? 'manual' : 'manual',
        condition: manualCondition.value,
        notes: manualNotes.value.trim() || null
      }
    ])
    toast.success(`"${manualName.value.trim()}" ditambahkan ke stok.`)
    resetManualForm()
    showManualForm.value = false
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menambahkan bahan.')
  } finally {
    manualSaving.value = false
  }
}

async function handleAiPhotoChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    aiImagePayload.value = await prepareImageForAiVision(file)
    aiImageFileName.value = file.name
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Foto tidak dapat diproses.')
    input.value = ''
  }
}

function clearAiPhoto(): void {
  aiImagePayload.value = null
  aiImageFileName.value = null
}

async function handleAiParse(): Promise<void> {
  const familyId = householdStore.family?.id
  if (!familyId) return
  if (!aiInputText.value.trim() && !aiImagePayload.value) {
    toast.error('Ketik daftar belanjaan atau pilih foto struk/kulkas terlebih dahulu.')
    return
  }

  aiLoading.value = true
  try {
    const res = await recipeAiService.parsePantryItems(familyId, {
      text: aiInputText.value,
      image: aiImagePayload.value
    })
    aiRemainingToday.value = res.meta.remainingToday
    if (res.data.items.length === 0) {
      toast.error('AI tidak menemukan bahan makanan dari input tersebut.')
      return
    }
    aiDraftItems.value = res.data.items.map((item) => ({ ...item, selected: true }))
    toast.success(`AI menemukan ${res.data.items.length} bahan. Periksa sebelum menyimpan.`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memproses input AI.')
  } finally {
    aiLoading.value = false
  }
}

async function handleSaveAiDrafts(): Promise<void> {
  const selected = aiDraftItems.value
    .filter((item) => item.selected && item.name.trim().length > 0)
    .map(({ selected: _selected, ...rest }) => rest)

  if (selected.length === 0) {
    toast.error('Pilih minimal 1 bahan untuk disimpan.')
    return
  }

  aiSavingDrafts.value = true
  try {
    await pantryStore.addItems(selected)
    toast.success(`${selected.length} bahan berhasil ditambahkan ke stok kulkas.`)
    aiDraftItems.value = []
    aiInputText.value = ''
    clearAiPhoto()
    showAiPanel.value = false
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan bahan.')
  } finally {
    aiSavingDrafts.value = false
  }
}

async function handleConditionChange(item: PantryItem, event: Event): Promise<void> {
  const next = (event.target as HTMLSelectElement).value as PantryCondition
  busyItemId.value = item.id
  try {
    await pantryStore.updateCondition(item.id, next)
    toast.success(`Kondisi "${item.name}" diperbarui.`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memperbarui kondisi bahan.')
  } finally {
    busyItemId.value = null
  }
}

async function handleMarkDone(item: PantryItem, status: 'consumed' | 'discarded'): Promise<void> {
  busyItemId.value = item.id
  try {
    await pantryStore.markStatus(item.id, status)
    toast.success(
      status === 'consumed'
        ? `"${item.name}" ditandai sudah habis dipakai.`
        : `"${item.name}" ditandai dibuang.`
    )
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memperbarui status bahan.')
  } finally {
    busyItemId.value = null
  }
}

async function handleQuickBuyAgain(item: PantryItem): Promise<void> {
  busyItemId.value = item.id
  try {
    const { list } = await shoppingStore.quickAddOrCreateList({
      name: item.name,
      category: item.category,
      quantity: item.quantity !== null && item.quantity > 0 ? item.quantity : null,
      unit: item.unit
    })
    toast.success(`"${item.name}" ditambahkan ke daftar "${list.title}".`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menambahkan bahan ke daftar belanja.')
  } finally {
    busyItemId.value = null
  }
}
</script>

<template>
  <div class="pantry-page">
    <KitchenSubNav />

    <header class="pantry-hero">
      <div>
        <h1>Kulkas &amp; Stok Bahan</h1>
        <p class="pantry-hero__summary">
          {{ pantryStore.items.length }} bahan tersedia
          <template v-if="pantryStore.urgentItems.length > 0">
            · <strong class="text-danger-inline">{{ pantryStore.urgentItems.length }} perlu segera dipakai</strong>
          </template>
        </p>
      </div>

      <div class="pantry-hero__actions">
        <button
          type="button"
          class="btn-app btn-app--ghost"
          @click="showAiPanel = !showAiPanel; showManualForm = false"
        >
          <Sparkles :size="18" aria-hidden="true" />
          <span>Input Cepat AI</span>
        </button>
        <button
          type="button"
          class="btn-app btn-app--primary"
          @click="showManualForm = !showManualForm; showAiPanel = false"
        >
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah Bahan</span>
        </button>
      </div>
    </header>

    <!-- Panel Input Cepat AI (Teks atau Foto Struk/Kulkas) -->
    <section v-if="showAiPanel" class="panel-card panel-card--ai" aria-label="Input cepat bahan dengan AI">
      <div class="panel-card__head">
        <div>
          <h2>Input Cepat AI (Teks / Foto Struk &amp; Kulkas)</h2>
          <p>AI akan memecah bahan, memperkirakan tanggal kadaluarsa, dan memberi tips penyimpanan.</p>
        </div>
        <button type="button" class="icon-close" aria-label="Tutup panel AI" @click="showAiPanel = false">
          <X :size="18" aria-hidden="true" />
        </button>
      </div>

      <label class="field-label" for="ai-pantry-text">Daftar belanjaan atau isi kulkas</label>
      <textarea
        id="ai-pantry-text"
        v-model="aiInputText"
        rows="3"
        class="app-input"
        placeholder="Contoh: Beli dada ayam 500g taruh freezer, bayam 2 ikat, wortel 3 buah, susu UHT 1 liter di kulkas"
      />

      <div class="ai-upload-row">
        <label class="btn-app btn-app--ghost upload-label">
          <Camera :size="18" aria-hidden="true" />
          <span>{{ aiImageFileName ? 'Ganti Foto' : 'Foto Struk / Kulkas (Opsional)' }}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="sr-only"
            @change="handleAiPhotoChange"
          />
        </label>
        <span v-if="aiImageFileName" class="upload-pill">
          {{ aiImageFileName }}
          <button type="button" class="upload-pill__clear" aria-label="Hapus foto" @click="clearAiPhoto">
            <X :size="14" aria-hidden="true" />
          </button>
        </span>
      </div>

      <div class="panel-card__footer">
        <AiActionButton
          label="Ekstrak Bahan dengan AI"
          loading-label="Menganalisis bahan..."
          :loading="aiLoading"
          :offline="isOffline"
          @click="handleAiParse"
        />
      </div>

      <!-- Preview Draf AI sebelum disimpan -->
      <div v-if="aiDraftItems.length > 0" class="draft-list">
        <AiDraftBanner
          title="Hasil ekstraksi AI siap ditinjau"
          message="Centang bahan yang ingin dimasukkan dan sesuaikan tanggal kadaluarsa bila perlu."
          :remaining-today="aiRemainingToday"
        />

        <ul class="draft-cards">
          <li v-for="(draft, idx) in aiDraftItems" :key="idx" class="draft-item">
            <label class="draft-item__check">
              <input v-model="draft.selected" type="checkbox" />
              <span class="sr-only">Pilih {{ draft.name }}</span>
            </label>
            <div class="draft-item__fields">
              <div class="draft-grid">
                <input v-model="draft.name" type="text" class="app-input" aria-label="Nama bahan" />
                <select v-model="draft.storageLocation" class="app-input" aria-label="Lokasi simpan">
                  <option v-for="loc in PANTRY_LOCATIONS" :key="loc.value" :value="loc.value">
                    {{ loc.label }}
                  </option>
                </select>
                <input
                  v-model="draft.expiresAt"
                  type="date"
                  class="app-input"
                  aria-label="Estimasi kadaluarsa"
                />
              </div>
              <p v-if="draft.storageTip" class="draft-tip">Tips: {{ draft.storageTip }}</p>
            </div>
          </li>
        </ul>

        <div class="panel-card__footer">
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="aiSavingDrafts"
            @click="aiDraftItems = []"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn-app btn-app--primary"
            :disabled="aiSavingDrafts"
            @click="handleSaveAiDrafts"
          >
            <Check :size="18" aria-hidden="true" />
            <span>{{ aiSavingDrafts ? 'Menyimpan...' : 'Simpan ke Kulkas' }}</span>
          </button>
        </div>
      </div>
    </section>

    <!-- Form Tambah Manual (100% Offline-Ready) -->
    <form v-if="showManualForm" class="panel-card" @submit.prevent="handleManualSubmit">
      <div class="panel-card__head">
        <h2>Tambah Bahan Manual</h2>
        <button type="button" class="icon-close" aria-label="Tutup formulir" @click="showManualForm = false">
          <X :size="18" aria-hidden="true" />
        </button>
      </div>

      <div class="form-grid">
        <div>
          <label class="field-label" for="manual-name">Nama bahan *</label>
          <input
            id="manual-name"
            v-model="manualName"
            type="text"
            class="app-input"
            required
            placeholder="Mis. Dada Ayam, Bayam, Telur"
          />
        </div>
        <div>
          <label class="field-label" for="manual-category">Kategori</label>
          <select id="manual-category" v-model="manualCategory" class="app-input">
            <option v-for="cat in PANTRY_CATEGORIES" :key="cat.value" :value="cat.value">
              {{ cat.label }}
            </option>
          </select>
        </div>
        <div>
          <label class="field-label" for="manual-location">Lokasi simpan</label>
          <select id="manual-location" v-model="manualLocation" class="app-input">
            <option v-for="loc in PANTRY_LOCATIONS" :key="loc.value" :value="loc.value">
              {{ loc.label }}
            </option>
          </select>
        </div>
        <div class="qty-pair">
          <div>
            <label class="field-label" for="manual-qty">Jumlah</label>
            <input id="manual-qty" v-model="manualQuantity" type="number" step="any" min="0" class="app-input" placeholder="500" />
          </div>
          <div>
            <label class="field-label" for="manual-unit">Satuan</label>
            <input id="manual-unit" v-model="manualUnit" type="text" class="app-input" placeholder="gram / ikat" />
          </div>
        </div>
        <div>
          <label class="field-label" for="manual-expiry">Tanggal kadaluarsa</label>
          <input id="manual-expiry" v-model="manualExpiresAt" type="date" class="app-input" />
        </div>
        <div>
          <label class="field-label" for="manual-condition">Kondisi saat ini</label>
          <select id="manual-condition" v-model="manualCondition" class="app-input">
            <option v-for="cond in PANTRY_CONDITIONS" :key="cond.value" :value="cond.value">
              {{ cond.label }}
            </option>
          </select>
        </div>
      </div>

      <div class="manual-notes">
        <label class="field-label" for="manual-notes">Catatan (opsional)</label>
        <input
          id="manual-notes"
          v-model="manualNotes"
          type="text"
          class="app-input"
          placeholder="Mis. Kemasan sudah dibuka"
        />
      </div>

      <div class="panel-card__footer">
        <button type="button" class="btn-app btn-app--ghost" @click="showManualForm = false">Batal</button>
        <button type="submit" class="btn-app btn-app--primary" :disabled="manualSaving">
          {{ manualSaving ? 'Menyimpan...' : 'Simpan bahan' }}
        </button>
      </div>
    </form>

    <!-- Filter & Pencarian -->
    <section v-if="pantryStore.items.length > 0" class="pantry-filters" aria-label="Filter stok bahan">
      <div class="search-wrap">
        <Search :size="18" class="search-icon" aria-hidden="true" />
        <input
          v-model="searchQuery"
          type="search"
          class="app-input search-input"
          placeholder="Cari bahan di kulkas..."
          aria-label="Cari bahan di kulkas"
        />
      </div>

      <div class="chip-row">
        <button
          type="button"
          class="filter-chip"
          :class="{ 'is-active': locationFilter === 'all' && !urgentOnly }"
          @click="locationFilter = 'all'; urgentOnly = false"
        >
          Semua ({{ pantryStore.items.length }})
        </button>
        <button
          type="button"
          class="filter-chip filter-chip--urgent"
          :class="{ 'is-active': urgentOnly }"
          @click="urgentOnly = !urgentOnly"
        >
          Segera Dipakai ({{ pantryStore.urgentItems.length }})
        </button>
        <button
          v-for="loc in PANTRY_LOCATIONS"
          :key="loc.value"
          type="button"
          class="filter-chip"
          :class="{ 'is-active': locationFilter === loc.value }"
          @click="locationFilter = locationFilter === loc.value ? 'all' : loc.value"
        >
          {{ loc.label }}
        </button>
      </div>
    </section>

    <LoadingState v-if="pantryStore.loading && !pantryStore.loaded" message="Memuat stok kulkas..." />

    <ErrorState
      v-else-if="pantryStore.error"
      title="Stok kulkas belum bisa dimuat"
      :message="pantryStore.error"
      retry-label="Coba lagi"
      @retry="pantryStore.loadAvailable"
    />

    <EmptyState
      v-else-if="pantryStore.items.length === 0"
      title="Belum ada bahan tercatat"
      message="Catat isi kulkas atau scan struk belanja agar Anda bisa memantau kadaluarsa dan meminta ide resep AI."
      :icon="Refrigerator"
    >
      <button type="button" class="btn-app btn-app--primary" @click="showAiPanel = true">
        <Sparkles :size="18" aria-hidden="true" />
        <span>Coba Input Cepat AI</span>
      </button>
    </EmptyState>

    <EmptyState
      v-else-if="filteredItems.length === 0"
      title="Tidak ada bahan yang cocok"
      message="Ubah kata kunci pencarian atau pilih filter lokasi lain."
      :icon="Search"
    />

    <ul v-else class="pantry-list">
      <li
        v-for="item in filteredItems"
        :key="item.id"
        class="pantry-card"
        :class="`urgency-${getExpiryUrgency(item)}`"
      >
        <div class="pantry-card__main">
          <div class="pantry-card__top">
            <h3>{{ item.name }}</h3>
            <span class="expiry-badge" :class="`expiry-badge--${getExpiryUrgency(item)}`">
              {{ formatExpiryBadge(item) }}
            </span>
          </div>

          <p class="pantry-meta">
            <span>{{ PANTRY_LOCATION_LABELS[item.storageLocation] }}</span>
            <span>· {{ PANTRY_CATEGORY_LABELS[item.category] }}</span>
            <span v-if="item.quantity !== null">
              · {{ item.quantity }}{{ item.unit ? ` ${item.unit}` : '' }}
            </span>
            <span v-else-if="item.unit">· {{ item.unit }}</span>
            <span v-if="item.expiresAt">· Exp: {{ item.expiresAt }}</span>
          </p>

          <p v-if="item.storageTip" class="pantry-tip">{{ item.storageTip }}</p>
          <p v-if="item.notes" class="pantry-notes">{{ item.notes }}</p>
        </div>

        <div class="pantry-card__controls">
          <select
            class="app-input condition-select"
            :value="item.condition"
            :disabled="busyItemId === item.id"
            :aria-label="`Kondisi ${item.name}`"
            @change="handleConditionChange(item, $event)"
          >
            <option v-for="cond in PANTRY_CONDITIONS" :key="cond.value" :value="cond.value">
              {{ cond.label }}
            </option>
          </select>

          <button
            type="button"
            class="btn-mini"
            :disabled="busyItemId === item.id"
            :aria-label="`Masukkan ${item.name} ke daftar belanja`"
            @click="handleQuickBuyAgain(item)"
          >
            <ShoppingBasket :size="16" aria-hidden="true" />
            <span>Beli lagi</span>
          </button>

          <button
            type="button"
            class="btn-mini btn-mini--ok"
            :disabled="busyItemId === item.id"
            title="Tandai sudah habis dimasak"
            @click="handleMarkDone(item, 'consumed')"
          >
            <Check :size="16" aria-hidden="true" />
            <span>Habis</span>
          </button>

          <button
            type="button"
            class="btn-mini btn-mini--danger"
            :disabled="busyItemId === item.id"
            title="Tandai dibuang"
            @click="handleMarkDone(item, 'discarded')"
          >
            <Trash2 :size="16" aria-hidden="true" />
            <span class="sr-only">Buang {{ item.name }}</span>
          </button>
        </div>
      </li>
    </ul>

    <!-- Banner Ajak Masak AI jika ada bahan tersedia -->
    <aside v-if="pantryStore.items.length > 0" class="cta-ai-bar">
      <div>
        <strong>Bingung masak apa dari stok ini?</strong>
        <p>AI akan memprioritaskan bahan yang paling dekat tanggal kadaluarsanya.</p>
      </div>
      <RouterLink :to="{ name: 'recipes-ai' }" class="btn-app btn-app--primary">
        <Sparkles :size="18" aria-hidden="true" />
        <span>Buat Resep AI</span>
      </RouterLink>
    </aside>
  </div>
</template>

<style scoped>
.pantry-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.pantry-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-3);
}

.pantry-hero h1 {
  font-size: var(--text-2xl);
}

.pantry-hero__summary {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.text-danger-inline {
  color: var(--color-danger);
}

.pantry-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.panel-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.panel-card--ai {
  background: var(--tone-lavender);
}

.panel-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.panel-card__head h2 {
  font-size: var(--text-lg);
}

.panel-card__head p {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.icon-close {
  display: inline-grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-muted);
}

.field-label {
  display: block;
  margin-bottom: var(--space-1);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-heading);
}

.app-input {
  width: 100%;
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-3);
  font-family: var(--font-body);
  font-size: var(--text-base);
  color: var(--color-text);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
}

.ai-upload-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.upload-label {
  cursor: pointer;
}

.upload-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
}

.upload-pill__clear {
  border: 0;
  background: transparent;
  padding: 2px;
  color: var(--color-text-muted);
}

.panel-card__footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

.draft-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

.draft-cards {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.draft-item {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.draft-item__check {
  padding-top: var(--space-2);
}

.draft-item__fields {
  flex: 1;
  min-width: 0;
}

.draft-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-2);
}

.draft-tip {
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.qty-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-2);
}

.pantry-filters {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.search-wrap {
  position: relative;
}

.search-icon {
  position: absolute;
  left: var(--space-3);
  top: 50%;
  transform: translateY(-50%);
  color: var(--color-text-muted);
  pointer-events: none;
}

.search-input {
  padding-left: 2.5rem;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.filter-chip {
  min-height: 2.25rem;
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
}

.filter-chip.is-active {
  background: var(--color-primary);
  color: var(--color-on-primary);
  border-color: var(--color-primary);
}

.filter-chip--urgent.is-active {
  background: var(--color-danger);
  border-color: var(--color-danger);
}

.pantry-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.pantry-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-left-width: 4px;
  border-radius: var(--radius-lg);
}

.urgency-expired {
  border-left-color: var(--color-danger);
}

.urgency-expiring_soon {
  border-left-color: var(--color-warning-icon);
}

.urgency-fresh {
  border-left-color: var(--color-success);
}

.pantry-card__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.pantry-card__top h3 {
  font-size: var(--text-base);
}

.expiry-badge {
  padding: 2px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 600;
  border-radius: var(--radius-pill);
}

.expiry-badge--expired {
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
}

.expiry-badge--expiring_soon {
  color: var(--color-warning-icon);
  background: var(--tone-butter);
}

.expiry-badge--fresh {
  color: var(--color-success);
  background: var(--color-success-soft);
}

.expiry-badge--none {
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
}

.pantry-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.pantry-tip,
.pantry-notes {
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.pantry-card__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.condition-select {
  flex: 1 1 9rem;
  min-height: var(--touch-target);
  font-size: var(--text-sm);
}

.btn-mini {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  min-height: var(--touch-target);
  padding: 0 var(--space-3);
  font-size: var(--text-xs);
  font-weight: 600;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
  background: var(--color-surface);
}

.btn-mini--ok {
  color: var(--color-success);
  border-color: var(--color-success);
}

.btn-mini--danger {
  color: var(--color-danger);
}

.cta-ai-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--tone-peach);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.cta-ai-bar p {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

@media (min-width: 640px) {
  .form-grid,
  .draft-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .pantry-card {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }

  .pantry-card__controls {
    flex-wrap: nowrap;
    flex-shrink: 0;
  }
}
</style>
