<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Clock,
  FileText,
  Refrigerator,
  Sparkles,
  Users,
  X
} from 'lucide-vue-next'
import AiActionButton from '@/components/common/AiActionButton.vue'
import AiDraftBanner from '@/components/common/AiDraftBanner.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import KitchenSubNav from '@/modules/recipes/components/KitchenSubNav.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import {
  formatExpiryBadge,
  getExpiryUrgency,
  prepareImageForAiVision,
  type AiVisionImagePayload
} from '@/modules/pantry/services/pantryService'
import { usePantryStore } from '@/modules/pantry/stores/pantry'
import {
  recipeAiService,
  setPendingAiRecipeDraft,
  type AiRecipeDraft
} from '@/modules/recipes/services/recipeAiService'
import {
  RECIPE_DIFFICULTIES,
  RECIPE_DIFFICULTY_LABELS,
  type RecipeDifficulty
} from '@/modules/recipes/types/recipe'
import { isBrowserOffline } from '@/services/aiService'

const router = useRouter()
const householdStore = useHouseholdStore()
const pantryStore = usePantryStore()
const toast = useToast()

const activeMode = ref<'from_pantry' | 'import'>('from_pantry')

// Mode 1: Generate from pantry
const selectedItemIds = ref<string[]>([])
const maxMinutes = ref<number | null>(30)
const difficulty = ref<RecipeDifficulty | 'any'>('any')
const servings = ref<number | null>(3)
const extraNotes = ref('')
const generating = ref(false)
const generatedRecipes = ref<AiRecipeDraft[]>([])
const foodSafetyNote = ref<string | null>(null)
const remainingToday = ref<number | null>(null)

// Mode 2: Import recipe
const importText = ref('')
const importImageName = ref<string | null>(null)
const importImagePayload = ref<AiVisionImagePayload | null>(null)
const importing = ref(false)
const importedDraft = ref<AiRecipeDraft | null>(null)

const isOffline = computed(() => isBrowserOffline())

const usablePantryItems = computed(() =>
  pantryStore.sortedItems.filter((item) => item.condition !== 'spoiled')
)

function syncDefaultSelection(): void {
  if (selectedItemIds.value.length === 0 && usablePantryItems.value.length > 0) {
    selectedItemIds.value = usablePantryItems.value.slice(0, 15).map((item) => item.id)
  }
}

onMounted(async () => {
  if (householdStore.family?.id && !pantryStore.loaded && !pantryStore.loading) {
    await pantryStore.loadAvailable()
  }
  syncDefaultSelection()
})

watch(usablePantryItems, () => {
  syncDefaultSelection()
})

function toggleItemSelection(id: string): void {
  if (selectedItemIds.value.includes(id)) {
    selectedItemIds.value = selectedItemIds.value.filter((itemId) => itemId !== id)
  } else {
    selectedItemIds.value = [...selectedItemIds.value, id]
  }
}

function selectAllUrgent(): void {
  const urgentIds = usablePantryItems.value
    .filter((item) => {
      const urg = getExpiryUrgency(item)
      return urg === 'expired' || urg === 'expiring_soon'
    })
    .map((item) => item.id)
  selectedItemIds.value = urgentIds.length > 0 ? urgentIds : usablePantryItems.value.map((i) => i.id)
}

async function handleGenerate(): Promise<void> {
  const familyId = householdStore.family?.id
  if (!familyId) return

  const chosen = usablePantryItems.value
    .filter((item) => selectedItemIds.value.includes(item.id))
    .map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unit: item.unit,
      expiresAt: item.expiresAt,
      condition: item.condition,
      storageLocation: item.storageLocation
    }))

  if (chosen.length === 0) {
    toast.error('Pilih minimal 1 bahan dari kulkas.')
    return
  }

  generating.value = true
  try {
    const res = await recipeAiService.generateFromPantry(familyId, {
      pantryItems: chosen,
      preferences: {
        maxMinutes: maxMinutes.value,
        difficulty: difficulty.value,
        servings: servings.value,
        extraNotes: extraNotes.value
      }
    })
    generatedRecipes.value = res.data.recipes
    foodSafetyNote.value = res.data.foodSafetyNote
    remainingToday.value = res.meta.remainingToday
    if (res.data.recipes.length === 0) {
      toast.error('AI belum menemukan ide resep dari kombinasi bahan tersebut.')
    }
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal membuat ide resep.')
  } finally {
    generating.value = false
  }
}

async function handleImportPhotoChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    importImagePayload.value = await prepareImageForAiVision(file)
    importImageName.value = file.name
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Foto resep tidak dapat diproses.')
    input.value = ''
  }
}

async function handleImportRecipe(): Promise<void> {
  const familyId = householdStore.family?.id
  if (!familyId) return
  if (!importText.value.trim() && !importImagePayload.value) {
    toast.error('Tempel teks resep atau pilih foto resep terlebih dahulu.')
    return
  }

  importing.value = true
  try {
    const res = await recipeAiService.importRecipe(familyId, {
      rawText: importText.value,
      image: importImagePayload.value
    })
    importedDraft.value = res.data.recipe
    remainingToday.value = res.meta.remainingToday
    toast.success('Resep berhasil dirapikan AI. Tinjau lalu buka di editor untuk menyimpan.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal merapikan resep.')
  } finally {
    importing.value = false
  }
}

function openDraftInEditor(draft: AiRecipeDraft): void {
  setPendingAiRecipeDraft(draft, remainingToday.value)
  void router.push({ name: 'recipe-create', query: { from: 'ai' } })
}
</script>

<template>
  <div class="ai-recipe-page">
    <KitchenSubNav />

    <header class="ai-hero">
      <h1>AI Masak</h1>
      <p>Buat ide resep dari stok kulkas yang hampir kadaluarsa, atau rapikan catatan resep secara otomatis.</p>
    </header>

    <div class="mode-switch" role="tablist" aria-label="Pilih mode AI resep">
      <button
        type="button"
        role="tab"
        class="mode-pill"
        :class="{ 'is-active': activeMode === 'from_pantry' }"
        :aria-selected="activeMode === 'from_pantry'"
        @click="activeMode = 'from_pantry'"
      >
        <Sparkles :size="16" aria-hidden="true" />
        <span>Dari Isi Kulkas</span>
      </button>
      <button
        type="button"
        role="tab"
        class="mode-pill"
        :class="{ 'is-active': activeMode === 'import' }"
        :aria-selected="activeMode === 'import'"
        @click="activeMode = 'import'"
      >
        <FileText :size="16" aria-hidden="true" />
        <span>Impor Teks / Foto Resep</span>
      </button>
    </div>

    <!-- MODE A: Dari Isi Kulkas -->
    <template v-if="activeMode === 'from_pantry'">
      <EmptyState
        v-if="pantryStore.loaded && usablePantryItems.length === 0"
        title="Belum ada bahan di kulkas"
        message="Tambahkan bahan di tab Kulkas & Stok terlebih dahulu agar AI bisa merancang resep sesuai stok Anda."
        :icon="Refrigerator"
      >
        <RouterLink :to="{ name: 'recipes-pantry' }" class="btn-app btn-app--primary">
          Isi Stok Kulkas
        </RouterLink>
      </EmptyState>

      <section v-else class="panel-card">
        <div class="panel-head">
          <h2>1. Pilih Bahan Kulkas</h2>
          <button type="button" class="text-link small-link" @click="selectAllUrgent">
            Prioritaskan hampir kadaluarsa
          </button>
        </div>

        <div class="pantry-picker">
          <button
            v-for="item in usablePantryItems"
            :key="item.id"
            type="button"
            class="pantry-chip"
            :class="[
              `urgency-${getExpiryUrgency(item)}`,
              { 'is-selected': selectedItemIds.includes(item.id) }
            ]"
            @click="toggleItemSelection(item.id)"
          >
            <span>{{ item.name }}</span>
            <small>{{ formatExpiryBadge(item) }}</small>
          </button>
        </div>

        <h2 class="sub-heading">2. Preferensi Masakan (Opsional)</h2>
        <div class="pref-grid">
          <div>
            <label class="field-label" for="ai-max-min">Maks. waktu masak</label>
            <select id="ai-max-min" v-model="maxMinutes" class="app-input">
              <option :value="null">Bebas</option>
              <option :value="15">≤ 15 menit (cepat)</option>
              <option :value="30">≤ 30 menit</option>
              <option :value="45">≤ 45 menit</option>
              <option :value="60">≤ 60 menit</option>
            </select>
          </div>
          <div>
            <label class="field-label" for="ai-diff">Tingkat kesulitan</label>
            <select id="ai-diff" v-model="difficulty" class="app-input">
              <option value="any">Bebas</option>
              <option v-for="d in RECIPE_DIFFICULTIES" :key="d.value" :value="d.value">
                {{ d.label }}
              </option>
            </select>
          </div>
          <div>
            <label class="field-label" for="ai-servings">Porsi</label>
            <input id="ai-servings" v-model.number="servings" type="number" min="1" max="20" class="app-input" />
          </div>
        </div>

        <div>
          <label class="field-label" for="ai-notes">Catatan tambahan keluarga</label>
          <input
            id="ai-notes"
            v-model="extraNotes"
            type="text"
            class="app-input"
            placeholder="Mis. Tidak pedas untuk anak, tanpa santan, berkuah hangat"
          />
        </div>

        <div class="panel-footer">
          <AiActionButton
            label="Buatkan Ide Resep"
            loading-label="Meracik resep dari kulkas..."
            :loading="generating"
            :offline="isOffline"
            @click="handleGenerate"
          />
        </div>
      </section>

      <!-- Hasil Ide Resep AI -->
      <section v-if="generatedRecipes.length > 0" class="results-section" aria-label="Hasil rekomendasi resep AI">
        <AiDraftBanner
          title="Rekomendasi resep dari AI"
          message="Klik 'Buka di Editor & Simpan' untuk meninjau dan menyimpannya ke koleksi resep keluarga."
          :remaining-today="remainingToday"
        />

        <aside v-if="foodSafetyNote" class="safety-note" role="note">
          <AlertTriangle :size="18" aria-hidden="true" />
          <p>{{ foodSafetyNote }}</p>
        </aside>

        <div class="draft-grid">
          <article v-for="(draft, idx) in generatedRecipes" :key="idx" class="recipe-draft-card">
            <h3>{{ draft.title }}</h3>
            <p v-if="draft.description" class="draft-desc">{{ draft.description }}</p>

            <div class="draft-meta">
              <span>{{ RECIPE_DIFFICULTY_LABELS[draft.difficulty] }}</span>
              <span v-if="draft.servings">
                <Users :size="14" aria-hidden="true" /> {{ draft.servings }} porsi
              </span>
              <span v-if="(draft.preparationMinutes ?? 0) + (draft.cookingMinutes ?? 0) > 0">
                <Clock :size="14" aria-hidden="true" />
                {{ (draft.preparationMinutes ?? 0) + (draft.cookingMinutes ?? 0) }} menit
              </span>
            </div>

            <div v-if="draft.usedPantryNames.length > 0" class="tag-block">
              <strong>Bahan kulkas terpakai:</strong>
              <span>{{ draft.usedPantryNames.join(', ') }}</span>
            </div>

            <div v-if="draft.missingIngredients.length > 0" class="tag-block tag-block--muted">
              <strong>Bahan tambahan:</strong>
              <span>{{ draft.missingIngredients.join(', ') }}</span>
            </div>

            <p class="draft-counts">
              {{ draft.ingredients.length }} bahan · {{ draft.steps.length }} langkah memasak
            </p>

            <button
              type="button"
              class="btn-app btn-app--primary draft-open-btn"
              @click="openDraftInEditor(draft)"
            >
              <span>Buka di Editor &amp; Simpan</span>
              <ArrowRight :size="16" aria-hidden="true" />
            </button>
          </article>
        </div>
      </section>
    </template>

    <!-- MODE B: Impor Teks / Foto Resep -->
    <template v-else>
      <section class="panel-card">
        <h2>Impor Resep dari Teks atau Foto</h2>
        <p class="panel-desc">
          Tempel catatan resep dari chat/media sosial atau unggah foto buku resep, AI akan merapikannya menjadi bahan dan langkah terstruktur.
        </p>

        <label class="field-label" for="import-raw-text">Teks resep</label>
        <textarea
          id="import-raw-text"
          v-model="importText"
          rows="5"
          class="app-input"
          placeholder="Tempel teks resep di sini..."
        />

        <div class="upload-row">
          <label class="btn-app btn-app--ghost upload-label">
            <Camera :size="18" aria-hidden="true" />
            <span>{{ importImageName ? 'Ganti Foto Resep' : 'Foto Buku / Catatan Resep (Opsional)' }}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="sr-only"
              @change="handleImportPhotoChange"
            />
          </label>
          <span v-if="importImageName" class="upload-pill">
            {{ importImageName }}
            <button
              type="button"
              class="upload-pill__clear"
              aria-label="Hapus foto resep"
              @click="importImageName = null; importImagePayload = null"
            >
              <X :size="14" aria-hidden="true" />
            </button>
          </span>
        </div>

        <div class="panel-footer">
          <AiActionButton
            label="Rapikan jadi Resep"
            loading-label="Membaca & merapikan resep..."
            :loading="importing"
            :offline="isOffline"
            @click="handleImportRecipe"
          />
        </div>
      </section>

      <section v-if="importedDraft" class="results-section">
        <AiDraftBanner
          title="Hasil impor AI siap ditinjau"
          message="Buka di editor resep untuk memeriksa takaran, kategori, dan menyimpannya."
          :remaining-today="remainingToday"
        />

        <article class="recipe-draft-card">
          <h3>{{ importedDraft.title }}</h3>
          <p v-if="importedDraft.description" class="draft-desc">{{ importedDraft.description }}</p>
          <p class="draft-counts">
            {{ importedDraft.ingredients.length }} bahan · {{ importedDraft.steps.length }} langkah memasak
          </p>
          <button
            type="button"
            class="btn-app btn-app--primary draft-open-btn"
            @click="openDraftInEditor(importedDraft)"
          >
            <span>Buka di Editor &amp; Simpan</span>
            <ArrowRight :size="16" aria-hidden="true" />
          </button>
        </article>
      </section>
    </template>
  </div>
</template>

<style scoped>
.ai-recipe-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.ai-hero h1 {
  font-size: var(--text-2xl);
}

.ai-hero p {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.mode-switch {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.mode-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-4);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
}

.mode-pill.is-active {
  background: var(--color-primary-soft);
  color: var(--color-primary-strong);
  border-color: var(--color-primary);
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

.panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.panel-card h2 {
  font-size: var(--text-lg);
}

.sub-heading {
  margin-top: var(--space-2);
}

.panel-desc {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.small-link {
  font-size: var(--text-xs);
}

.pantry-picker {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.pantry-chip {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.pantry-chip small {
  font-size: var(--text-xs);
  font-weight: 400;
  color: var(--color-text-muted);
}

.pantry-chip.is-selected {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
  color: var(--color-primary-strong);
}

.pantry-chip.urgency-expired,
.pantry-chip.urgency-expiring_soon {
  border-left: 3px solid var(--color-warning-icon);
}

.pref-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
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

.upload-row {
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
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
}

.upload-pill__clear {
  border: 0;
  background: transparent;
  padding: 2px;
  color: var(--color-text-muted);
}

.panel-footer {
  display: flex;
  justify-content: flex-end;
}

.results-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.safety-note {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  font-size: var(--text-sm);
  color: var(--color-warning-icon);
  background: var(--tone-butter);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.draft-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.recipe-draft-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.recipe-draft-card h3 {
  font-size: var(--text-lg);
}

.draft-desc {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.draft-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-primary-strong);
}

.draft-meta span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tag-block {
  font-size: var(--text-xs);
  color: var(--color-text);
}

.tag-block--muted {
  color: var(--color-text-muted);
}

.draft-counts {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.draft-open-btn {
  margin-top: auto;
  align-self: flex-start;
}

@media (min-width: 640px) {
  .pref-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .draft-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
