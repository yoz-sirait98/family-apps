<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { Dumbbell, FolderOpen, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import ExerciseCategoryManager from '@/modules/workouts/components/ExerciseCategoryManager.vue'
import ExerciseFormModal from '@/modules/workouts/components/ExerciseFormModal.vue'
import WorkoutSubNav from '@/modules/workouts/components/WorkoutSubNav.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import {
  filterExercises,
  formatDurationSeconds,
  getExerciseTypeShortLabel
} from '@/modules/workouts/services/workoutService'
import { useWorkoutsStore } from '@/modules/workouts/stores/workouts'
import {
  EXERCISE_TYPES,
  type Exercise,
  type ExerciseCategoryFilter,
  type ExerciseInput,
  type ExerciseType
} from '@/modules/workouts/types/workout'

const householdStore = useHouseholdStore()
const workoutsStore = useWorkoutsStore()
const toast = useToast()

const searchId = useId()
const typeSelectId = useId()

const searchQuery = ref('')
const categoryFilter = ref<ExerciseCategoryFilter>('all')
const typeFilter = ref<ExerciseType | 'all'>('all')
const showCategoryManager = ref(false)

const modalOpen = ref(false)
const editingExercise = ref<Exercise | null>(null)
const savingExercise = ref(false)

const deletingExercise = ref<Exercise | null>(null)
const deleting = ref(false)

onMounted(() => {
  if (householdStore.family?.id) {
    void workoutsStore.loadOverview()
  }
})

watch(
  () => householdStore.family?.id,
  (familyId) => {
    if (familyId && !workoutsStore.loaded && !workoutsStore.loading) {
      void workoutsStore.loadOverview()
    }
  }
)

const categoryNameById = computed<Record<string, string>>(() => {
  const map: Record<string, string> = {}
  for (const cat of workoutsStore.categories) {
    map[cat.id] = cat.name
  }
  return map
})

const exerciseCountByCategory = computed<Record<string, number>>(() => {
  const counts: Record<string, number> = {}
  for (const ex of workoutsStore.exercises) {
    if (ex.categoryId) {
      counts[ex.categoryId] = (counts[ex.categoryId] ?? 0) + 1
    }
  }
  return counts
})

const hasActiveFilter = computed(
  () =>
    searchQuery.value.trim().length > 0 ||
    categoryFilter.value !== 'all' ||
    typeFilter.value !== 'all'
)

const filteredExercises = computed(() =>
  filterExercises(workoutsStore.exercises, {
    query: searchQuery.value,
    categoryFilter: categoryFilter.value,
    typeFilter: typeFilter.value
  })
)

function openCreateModal(): void {
  editingExercise.value = null
  modalOpen.value = true
}

function openEditModal(exercise: Exercise): void {
  editingExercise.value = exercise
  modalOpen.value = true
}

function closeModal(): void {
  if (savingExercise.value) return
  modalOpen.value = false
  editingExercise.value = null
}

async function handleSaveExercise(payload: {
  input: ExerciseInput
  imageFile: File | null
  removeExistingMedia: boolean
}): Promise<void> {
  if (savingExercise.value) return
  savingExercise.value = true
  try {
    await workoutsStore.saveExercise(payload.input, {
      imageFile: payload.imageFile,
      removeExistingMedia: payload.removeExistingMedia
    })
    toast.success(payload.input.id ? 'Gerakan diperbarui.' : 'Gerakan ditambahkan ke pustaka.')
    modalOpen.value = false
    editingExercise.value = null
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan gerakan.')
  } finally {
    savingExercise.value = false
  }
}

async function confirmDelete(): Promise<void> {
  if (!deletingExercise.value || deleting.value) return
  deleting.value = true
  try {
    await workoutsStore.deleteExercise(deletingExercise.value.id)
    deletingExercise.value = null
    toast.success('Gerakan dihapus dari pustaka.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus gerakan.')
  } finally {
    deleting.value = false
  }
}

function resetFilters(): void {
  searchQuery.value = ''
  categoryFilter.value = 'all'
  typeFilter.value = 'all'
}
</script>

<template>
  <section class="exercise-page">
    <WorkoutSubNav />

    <header class="page-head">
      <div>
        <p class="eyebrow">Workout Keluarga</p>
        <h1 class="page-title">Pustaka Gerakan</h1>
        <p class="page-subtitle">
          Simpan gerakan latihan lengkap dengan tipe pengukuran, target otot, dan panduan.
        </p>
      </div>

      <div class="page-actions">
        <button
          type="button"
          class="btn-app btn-app--ghost"
          :aria-expanded="showCategoryManager"
          @click="showCategoryManager = !showCategoryManager"
        >
          <FolderOpen :size="18" aria-hidden="true" />
          <span>Kategori</span>
        </button>
        <button type="button" class="btn-app btn-app--primary" @click="openCreateModal">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah Gerakan</span>
        </button>
      </div>
    </header>

    <ExerciseCategoryManager
      v-if="showCategoryManager"
      :exercise-count-by-category="exerciseCountByCategory"
    />

    <LoadingState v-if="workoutsStore.loading && !workoutsStore.loaded" message="Memuat pustaka gerakan..." />

    <ErrorState
      v-else-if="workoutsStore.error"
      title="Gagal memuat pustaka gerakan"
      :message="workoutsStore.error"
      retry-label="Muat ulang"
      @retry="workoutsStore.loadOverview(true)"
    />

    <template v-else>
      <div v-if="workoutsStore.exercises.length > 0" class="filter-section">
        <div class="filter-row">
          <div class="search-wrap">
            <Search :size="18" class="search-icon" aria-hidden="true" />
            <label :for="searchId" class="sr-only">Cari gerakan</label>
            <input
              :id="searchId"
              v-model="searchQuery"
              type="search"
              class="form-control search-input"
              placeholder="Cari nama gerakan, target otot, atau alat..."
            />
          </div>

          <label :for="typeSelectId" class="sr-only">Filter tipe gerakan</label>
          <select :id="typeSelectId" v-model="typeFilter" class="form-select type-select">
            <option value="all">Semua tipe</option>
            <option v-for="t in EXERCISE_TYPES" :key="t.value" :value="t.value">
              {{ t.label }}
            </option>
          </select>

          <button v-if="hasActiveFilter" type="button" class="btn-reset" @click="resetFilters">
            <RotateCcw :size="16" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div v-if="workoutsStore.categories.length > 0" class="category-chips" role="group" aria-label="Filter kategori gerakan">
          <button
            type="button"
            class="chip"
            :class="{ 'is-active': categoryFilter === 'all' }"
            @click="categoryFilter = 'all'"
          >
            Semua ({{ workoutsStore.exercises.length }})
          </button>
          <button
            v-for="cat in workoutsStore.categories"
            :key="cat.id"
            type="button"
            class="chip"
            :class="{ 'is-active': categoryFilter === cat.id }"
            @click="categoryFilter = categoryFilter === cat.id ? 'all' : cat.id"
          >
            {{ cat.name }} ({{ exerciseCountByCategory[cat.id] ?? 0 }})
          </button>
        </div>
      </div>

      <EmptyState
        v-if="workoutsStore.exercises.length === 0"
        title="Pustaka gerakan masih kosong"
        message="Tambahkan gerakan pertama seperti Push-Up, Squat, atau Plank agar bisa disusun ke dalam program latihan."
        :icon="Dumbbell"
      >
        <button type="button" class="btn-app btn-app--primary" @click="openCreateModal">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah Gerakan Pertama</span>
        </button>
      </EmptyState>

      <EmptyState
        v-else-if="filteredExercises.length === 0"
        title="Gerakan tidak ditemukan"
        message="Tidak ada gerakan yang cocok dengan pencarian atau filter saat ini."
        :icon="Search"
      >
        <button type="button" class="btn-app btn-app--ghost" @click="resetFilters">
          <RotateCcw :size="16" aria-hidden="true" />
          <span>Reset Filter</span>
        </button>
      </EmptyState>

      <div v-else class="exercise-grid">
        <article v-for="exercise in filteredExercises" :key="exercise.id" class="exercise-card">
          <div class="exercise-card__head">
            <img
              v-if="exercise.mediaPath && workoutsStore.mediaUrls[exercise.mediaPath]"
              :src="workoutsStore.mediaUrls[exercise.mediaPath]"
              :alt="exercise.name"
              class="exercise-card__thumb"
            />
            <div v-else class="exercise-card__thumb exercise-card__thumb--placeholder" aria-hidden="true">
              <Dumbbell :size="20" />
            </div>

            <div class="exercise-card__title-wrap">
              <h2 class="exercise-card__name">{{ exercise.name }}</h2>
              <div class="exercise-card__badges">
                <span class="type-badge">{{ getExerciseTypeShortLabel(exercise.exerciseType) }}</span>
                <span v-if="exercise.categoryId && categoryNameById[exercise.categoryId]" class="meta-badge">
                  {{ categoryNameById[exercise.categoryId] }}
                </span>
              </div>
            </div>
          </div>

          <p v-if="exercise.description" class="exercise-card__desc">{{ exercise.description }}</p>

          <dl class="exercise-card__details">
            <div v-if="exercise.muscleGroup">
              <dt>Target otot</dt>
              <dd>{{ exercise.muscleGroup }}</dd>
            </div>
            <div v-if="exercise.equipment">
              <dt>Alat</dt>
              <dd>{{ exercise.equipment }}</dd>
            </div>
            <div v-if="exercise.exerciseType === 'duration' && exercise.defaultDurationSeconds">
              <dt>Durasi bawaan</dt>
              <dd>{{ formatDurationSeconds(exercise.defaultDurationSeconds) }}</dd>
            </div>
          </dl>

          <p v-if="exercise.instructions" class="exercise-card__instructions">
            {{ exercise.instructions }}
          </p>

          <footer class="exercise-card__actions">
            <button type="button" class="btn-card" @click="openEditModal(exercise)">
              <Pencil :size="15" aria-hidden="true" />
              <span>Ubah</span>
            </button>
            <button
              type="button"
              class="btn-card btn-card--danger"
              @click="deletingExercise = exercise"
            >
              <Trash2 :size="15" aria-hidden="true" />
              <span>Hapus</span>
            </button>
          </footer>
        </article>
      </div>
    </template>

    <ExerciseFormModal
      :open="modalOpen"
      :exercise="editingExercise"
      :categories="workoutsStore.categories"
      :existing-media-url="
        editingExercise?.mediaPath ? workoutsStore.mediaUrls[editingExercise.mediaPath] ?? null : null
      "
      :saving="savingExercise"
      @close="closeModal"
      @submit="handleSaveExercise"
    />

    <ConfirmDialog
      :open="deletingExercise !== null"
      title="Hapus gerakan latihan?"
      :message="
        deletingExercise
          ? `Gerakan '${deletingExercise.name}' akan dihapus permanen. Gerakan yang masih dipakai di program latihan tidak dapat dihapus.`
          : ''
      "
      confirm-label="Ya, hapus"
      danger
      :busy="deleting"
      @cancel="deletingExercise = null"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped>
.exercise-page {
  display: flex;
  flex-direction: column;
}

.page-head {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-bottom: var(--space-6);
}

.page-title {
  font-size: var(--text-2xl);
  margin-top: var(--space-1);
}

.page-subtitle {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.page-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

@media (min-width: 720px) {
  .page-head {
    flex-direction: row;
    align-items: flex-end;
    justify-content: space-between;
  }
}

.filter-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-bottom: var(--space-5);
}

.filter-row {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

@media (min-width: 640px) {
  .filter-row {
    flex-direction: row;
    align-items: center;
  }
}

.search-wrap {
  position: relative;
  flex: 1;
}

.search-icon {
  position: absolute;
  top: 50%;
  left: var(--space-3);
  transform: translateY(-50%);
  color: var(--color-text-muted);
  pointer-events: none;
}

.search-input {
  min-height: var(--touch-target);
  padding-left: 2.5rem;
  border-radius: var(--radius-md);
  border-color: var(--color-border-strong);
}

.type-select {
  min-height: var(--touch-target);
  border-radius: var(--radius-md);
  border-color: var(--color-border-strong);
}

@media (min-width: 640px) {
  .type-select {
    width: 14rem;
  }
}

.btn-reset {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: var(--touch-target);
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
}

.category-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.chip {
  min-height: 2.25rem;
  padding: 0 var(--space-3);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
}

.chip.is-active {
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-color: var(--color-primary-strong);
}

.exercise-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

@media (min-width: 640px) {
  .exercise-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.exercise-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.exercise-card__head {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.exercise-card__thumb {
  width: 3.5rem;
  height: 3.5rem;
  flex: 0 0 3.5rem;
  object-fit: cover;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
}

.exercise-card__thumb--placeholder {
  display: grid;
  place-items: center;
  color: var(--color-primary-strong);
  background: var(--tone-mint);
}

.exercise-card__title-wrap {
  min-width: 0;
  flex: 1;
}

.exercise-card__name {
  font-size: var(--text-base);
  word-break: break-word;
}

.exercise-card__badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: var(--space-1);
}

.type-badge,
.meta-badge {
  padding: 2px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 600;
  border-radius: var(--radius-pill);
}

.type-badge {
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
}

.meta-badge {
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
}

.exercise-card__desc,
.exercise-card__instructions {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.exercise-card__instructions {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  padding-top: var(--space-2);
  border-top: 1px dashed var(--color-border);
}

.exercise-card__details {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin: 0;
  font-size: var(--text-xs);
}

.exercise-card__details dt {
  color: var(--color-text-muted);
  font-weight: 600;
}

.exercise-card__details dd {
  margin: 0;
  color: var(--color-heading);
  font-weight: 700;
}

.exercise-card__actions {
  display: flex;
  gap: var(--space-2);
  margin-top: auto;
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

.btn-card {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  min-height: var(--touch-target);
  padding: 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-primary-strong);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.btn-card:hover {
  border-color: var(--color-primary-strong);
  background: var(--color-primary-soft);
}

.btn-card--danger {
  color: var(--color-danger);
}

.btn-card--danger:hover {
  border-color: var(--color-danger);
  background: var(--color-danger-soft);
}
</style>
