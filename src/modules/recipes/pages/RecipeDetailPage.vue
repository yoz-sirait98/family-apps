<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ChefHat, Clock, Heart, Pencil, RotateCcw, Trash2, Users } from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { totalMinutesOf } from '@/modules/recipes/services/recipeService'
import { useRecipesStore } from '@/modules/recipes/stores/recipes'
import { RECIPE_DIFFICULTY_LABELS, type RecipeDetail, type RecipeIngredient } from '@/modules/recipes/types/recipe'

const route = useRoute()
const router = useRouter()
const householdStore = useHouseholdStore()
const recipesStore = useRecipesStore()
const toast = useToast()

const recipe = ref<RecipeDetail | null>(null)
const loading = ref(true)
const errorMessage = ref<string | null>(null)

const togglingFavorite = ref(false)
const confirmDeleteOpen = ref(false)
const deleting = ref(false)

const checkedIngredientIds = ref<Set<string>>(new Set())
const checkedStepIds = ref<Set<string>>(new Set())

const recipeId = computed(() => String(route.params.id ?? ''))

async function loadDetail(): Promise<void> {
  const id = recipeId.value.trim()
  if (!id) {
    recipe.value = null
    loading.value = false
    return
  }

  loading.value = true
  errorMessage.value = null
  checkedIngredientIds.value = new Set()
  checkedStepIds.value = new Set()

  try {
    const tasks: Promise<unknown>[] = []
    if (householdStore.family?.id && !recipesStore.loaded) {
      tasks.push(recipesStore.loadOverview())
    }
    const detailPromise = recipesStore.fetchRecipeDetail(id)
    tasks.push(detailPromise)
    await Promise.all(tasks)
    recipe.value = await detailPromise
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Gagal memuat detail resep.'
  } finally {
    loading.value = false
  }
}

watch(
  recipeId,
  () => {
    void loadDetail()
  },
  { immediate: true }
)

const categoryName = computed(() =>
  recipe.value ? recipesStore.categoryNameOf(recipe.value.categoryId) : null
)

const coverUrl = computed(() =>
  recipe.value ? recipesStore.getCoverUrl(recipe.value.coverImagePath) : null
)

const totalMinutes = computed(() => (recipe.value ? totalMinutesOf(recipe.value) : null))

const hasCheckedProgress = computed(
  () => checkedIngredientIds.value.size > 0 || checkedStepIds.value.size > 0
)

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} menit`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest > 0 ? `${hours} jam ${rest} menit` : `${hours} jam`
}

function formatIngredientQuantity(item: RecipeIngredient): string {
  const parts: string[] = []
  if (item.quantity !== null) {
    parts.push(String(item.quantity))
  }
  if (item.unit) {
    parts.push(item.unit)
  }
  return parts.join(' ')
}

function toggleIngredientCheck(id: string): void {
  const next = new Set(checkedIngredientIds.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  checkedIngredientIds.value = next
}

function toggleStepCheck(id: string): void {
  const next = new Set(checkedStepIds.value)
  if (next.has(id)) {
    next.delete(id)
  } else {
    next.add(id)
  }
  checkedStepIds.value = next
}

function resetCookingChecks(): void {
  checkedIngredientIds.value = new Set()
  checkedStepIds.value = new Set()
}

async function handleToggleFavorite(): Promise<void> {
  if (!recipe.value) return
  togglingFavorite.value = true
  try {
    const next = await recipesStore.toggleFavorite(recipe.value.id, !recipe.value.isFavorite)
    recipe.value = { ...recipe.value, isFavorite: next }
    toast.success(next ? 'Resep ditambahkan ke favorit.' : 'Resep dihapus dari favorit.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal mengubah status favorit.')
  } finally {
    togglingFavorite.value = false
  }
}

async function handleConfirmDelete(): Promise<void> {
  if (!recipe.value) return
  deleting.value = true
  try {
    const deletedTitle = recipe.value.title
    await recipesStore.removeRecipe({
      id: recipe.value.id,
      coverImagePath: recipe.value.coverImagePath,
      steps: recipe.value.steps
    })
    confirmDeleteOpen.value = false
    toast.success(`Resep "${deletedTitle}" telah dihapus.`)
    await router.replace({ name: 'recipes' })
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus resep.')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="recipe-detail">
    <nav class="recipe-detail__back" aria-label="Navigasi kembali">
      <RouterLink :to="{ name: 'recipes' }" class="text-link">
        <ArrowLeft :size="18" aria-hidden="true" />
        <span>Koleksi Resep</span>
      </RouterLink>
    </nav>

    <LoadingState v-if="loading" message="Memuat detail resep" />

    <ErrorState
      v-else-if="errorMessage"
      title="Detail resep belum bisa dimuat"
      :message="errorMessage"
      retry-label="Coba lagi"
      @retry="loadDetail"
    />

    <EmptyState
      v-else-if="!recipe"
      title="Resep tidak ditemukan"
      message="Resep ini mungkin sudah dihapus atau alamat halamannya tidak lengkap."
      :icon="ChefHat"
    >
      <RouterLink :to="{ name: 'recipes' }" class="btn-app btn-app--primary">
        Kembali ke Koleksi Resep
      </RouterLink>
    </EmptyState>

    <template v-else>
      <header class="recipe-detail__header">
        <div class="recipe-detail__header-top">
          <div class="recipe-detail__pills">
            <span v-if="categoryName" class="status-pill">{{ categoryName }}</span>
            <span class="status-pill status-pill--muted">
              Tingkat {{ RECIPE_DIFFICULTY_LABELS[recipe.difficulty] }}
            </span>
            <span v-if="recipe.sourceName" class="recipe-detail__source">
              Asal: {{ recipe.sourceName }}
            </span>
          </div>

          <div class="recipe-detail__actions">
            <button
              type="button"
              class="btn-app btn-app--ghost"
              :class="{ 'is-favorite': recipe.isFavorite }"
              :aria-pressed="recipe.isFavorite"
              :disabled="togglingFavorite"
              @click="handleToggleFavorite"
            >
              <Heart :size="18" :fill="recipe.isFavorite ? 'currentColor' : 'none'" aria-hidden="true" />
              <span>{{ recipe.isFavorite ? 'Favorit' : 'Tandai favorit' }}</span>
            </button>

            <RouterLink
              :to="{ name: 'recipe-edit', params: { id: recipe.id } }"
              class="btn-app btn-app--ghost"
            >
              <Pencil :size="18" aria-hidden="true" />
              <span>Ubah</span>
            </RouterLink>

            <button
              type="button"
              class="btn-app btn-app--ghost recipe-detail__delete-btn"
              @click="confirmDeleteOpen = true"
            >
              <Trash2 :size="18" aria-hidden="true" />
              <span>Hapus</span>
            </button>
          </div>
        </div>

        <h1>{{ recipe.title }}</h1>

        <p v-if="recipe.description" class="recipe-detail__desc">
          {{ recipe.description }}
        </p>

        <dl
          v-if="
            recipe.preparationMinutes !== null ||
            recipe.cookingMinutes !== null ||
            recipe.servings !== null
          "
          class="recipe-detail__stats"
        >
          <div v-if="recipe.preparationMinutes !== null" class="recipe-detail__stat">
            <dt>Persiapan</dt>
            <dd>
              <Clock :size="16" aria-hidden="true" />
              <span>{{ formatMinutes(recipe.preparationMinutes) }}</span>
            </dd>
          </div>

          <div v-if="recipe.cookingMinutes !== null" class="recipe-detail__stat">
            <dt>Memasak</dt>
            <dd>
              <Clock :size="16" aria-hidden="true" />
              <span>{{ formatMinutes(recipe.cookingMinutes) }}</span>
            </dd>
          </div>

          <div
            v-if="
              totalMinutes !== null &&
              recipe.preparationMinutes !== null &&
              recipe.cookingMinutes !== null
            "
            class="recipe-detail__stat"
          >
            <dt>Total waktu</dt>
            <dd>{{ formatMinutes(totalMinutes) }}</dd>
          </div>

          <div v-if="recipe.servings !== null" class="recipe-detail__stat">
            <dt>Porsi</dt>
            <dd>
              <Users :size="16" aria-hidden="true" />
              <span>{{ recipe.servings }} porsi</span>
            </dd>
          </div>
        </dl>
      </header>

      <figure v-if="coverUrl" class="recipe-detail__cover">
        <img
          :src="coverUrl"
          :alt="`Foto masakan ${recipe.title}`"
          width="960"
          height="600"
          fetchpriority="high"
          class="recipe-detail__cover-img"
        />
      </figure>

      <div v-if="hasCheckedProgress" class="recipe-detail__progress-bar">
        <span>Sebagian bahan atau langkah sudah ditandai selesai untuk sesi memasak ini.</span>
        <button type="button" class="text-link" @click="resetCookingChecks">
          <RotateCcw :size="16" aria-hidden="true" />
          <span>Bersihkan tanda</span>
        </button>
      </div>

      <div class="recipe-detail__workspace">
        <section class="card-surface recipe-detail__panel" aria-labelledby="ingredients-heading">
          <div class="recipe-detail__panel-head">
            <h2 id="ingredients-heading">Bahan-bahan ({{ recipe.ingredients.length }})</h2>
            <p class="recipe-detail__panel-hint">Centang bahan yang sudah siap di meja dapur.</p>
          </div>

          <ul class="recipe-detail__ingredient-list">
            <li
              v-for="item in recipe.ingredients"
              :key="item.id"
              class="recipe-detail__ingredient-row"
              :class="{ 'is-checked': checkedIngredientIds.has(item.id) }"
            >
              <label class="recipe-detail__check-label">
                <input
                  type="checkbox"
                  :checked="checkedIngredientIds.has(item.id)"
                  @change="toggleIngredientCheck(item.id)"
                />
                <span class="recipe-detail__ingredient-text">
                  <strong v-if="formatIngredientQuantity(item)" class="recipe-detail__qty">
                    {{ formatIngredientQuantity(item) }}
                  </strong>
                  <span>{{ item.ingredientName }}</span>
                  <small v-if="item.notes" class="recipe-detail__ing-note">({{ item.notes }})</small>
                </span>
              </label>
            </li>
          </ul>
        </section>

        <section class="card-surface recipe-detail__panel" aria-labelledby="steps-heading">
          <div class="recipe-detail__panel-head">
            <h2 id="steps-heading">Langkah memasak ({{ recipe.steps.length }})</h2>
            <p class="recipe-detail__panel-hint">Ikuti urutan langkah dari awal hingga matang.</p>
          </div>

          <ol class="recipe-detail__step-list">
            <li
              v-for="(step, index) in recipe.steps"
              :key="step.id"
              class="recipe-detail__step-card"
              :class="{ 'is-checked': checkedStepIds.has(step.id) }"
            >
              <div class="recipe-detail__step-top">
                <span class="recipe-detail__step-badge">Langkah {{ index + 1 }}</span>
                <label class="recipe-detail__step-toggle">
                  <input
                    type="checkbox"
                    :checked="checkedStepIds.has(step.id)"
                    @change="toggleStepCheck(step.id)"
                  />
                  <span>Selesai</span>
                </label>
              </div>
              <p class="recipe-detail__step-text">{{ step.instruction }}</p>
            </li>
          </ol>
        </section>
      </div>

      <section
        v-if="recipe.notes"
        class="card-surface recipe-detail__notes"
        aria-labelledby="recipe-notes-heading"
      >
        <h2 id="recipe-notes-heading">Catatan dapur</h2>
        <p>{{ recipe.notes }}</p>
      </section>
    </template>

    <ConfirmDialog
      :open="confirmDeleteOpen"
      title="Hapus resep ini?"
      :message="`Resep &quot;${recipe?.title ?? ''}&quot; beserta daftar bahan, langkah memasak, dan foto sampulnya akan dihapus secara permanen.`"
      confirm-label="Hapus resep"
      danger
      :busy="deleting"
      @confirm="handleConfirmDelete"
      @cancel="confirmDeleteOpen = false"
    />
  </div>
</template>

<style scoped>
.recipe-detail {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.recipe-detail__header {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  background: var(--tone-peach);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
}

.recipe-detail__header-top {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.recipe-detail__pills {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.recipe-detail__source {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.recipe-detail__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.recipe-detail__actions .is-favorite {
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border-color: var(--color-danger-strong);
}

.recipe-detail__delete-btn {
  color: var(--color-danger-strong);
  border-color: var(--color-danger);
}

.recipe-detail__delete-btn:hover {
  color: var(--color-danger-active);
  background: var(--color-danger-soft);
  border-color: var(--color-danger-strong);
}

.recipe-detail__header h1 {
  font-size: var(--text-2xl);
  font-weight: 800;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
}

.recipe-detail__desc {
  max-width: 46rem;
  font-size: var(--text-base);
  color: var(--color-text-muted);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.recipe-detail__stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}

.recipe-detail__stat dt {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.recipe-detail__stat dd {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  margin: 2px 0 0;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.recipe-detail__cover {
  margin: 0;
  width: 100%;
  aspect-ratio: 16 / 10;
  max-height: 26rem;
  overflow: hidden;
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.recipe-detail__cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.recipe-detail__progress-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-3) var(--space-4);
  font-size: var(--text-sm);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.recipe-detail__workspace {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-5);
  align-items: start;
}

.recipe-detail__panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.recipe-detail__panel-head h2,
.recipe-detail__notes h2 {
  font-size: var(--text-lg);
}

.recipe-detail__panel-hint {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.recipe-detail__ingredient-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.recipe-detail__ingredient-row {
  border-bottom: 1px solid var(--color-border);
}

.recipe-detail__ingredient-row:last-child {
  border-bottom: 0;
}

.recipe-detail__check-label {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  min-height: var(--touch-target);
  padding-block: var(--space-2);
}

.recipe-detail__check-label input[type='checkbox'],
.recipe-detail__step-toggle input[type='checkbox'] {
  flex: none;
  width: 1.25rem;
  height: 1.25rem;
  margin-top: 2px;
  accent-color: var(--color-primary);
}

.recipe-detail__ingredient-text {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  min-width: 0;
  overflow-wrap: anywhere;
}

.recipe-detail__qty {
  color: var(--color-primary-strong);
}

.recipe-detail__ing-note {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

/* Status selesai ditandai dengan garis coret, bukan perubahan warna semata */
.recipe-detail__ingredient-row.is-checked .recipe-detail__ingredient-text {
  color: var(--color-text-muted);
  text-decoration: line-through;
}

.recipe-detail__step-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.recipe-detail__step-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-4);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.recipe-detail__step-card.is-checked {
  background: var(--color-surface);
  border-style: dashed;
}

.recipe-detail__step-card.is-checked .recipe-detail__step-text {
  color: var(--color-text-muted);
  text-decoration: line-through;
}

.recipe-detail__step-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.recipe-detail__step-badge {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.recipe-detail__step-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  padding-inline: var(--space-2);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.recipe-detail__step-text {
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.recipe-detail__notes {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.recipe-detail__notes p {
  color: var(--color-text);
  white-space: pre-line;
  overflow-wrap: anywhere;
}

/* Tahap 2: Tablet */
@media (min-width: 640px) {
  .recipe-detail__header {
    padding: var(--space-6);
  }

  .recipe-detail__header-top {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }

  .recipe-detail__stats {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* Tahap 3: Desktop */
@media (min-width: 960px) {
  .recipe-detail__workspace {
    grid-template-columns: minmax(19rem, 0.9fr) minmax(0, 1.45fr);
  }
}
</style>
