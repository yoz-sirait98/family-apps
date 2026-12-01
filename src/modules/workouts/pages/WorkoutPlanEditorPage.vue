<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Dumbbell,
  LoaderCircle,
  Plus,
  Save,
  Sparkles,
  Trash2
} from 'lucide-vue-next'
import AiDraftBanner from '@/components/common/AiDraftBanner.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import FormField from '@/components/common/FormField.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { consumePendingAiWorkoutPlan } from '@/modules/workouts/services/workoutAiService'
import { getExerciseTypeShortLabel } from '@/modules/workouts/services/workoutService'
import { useWorkoutsStore } from '@/modules/workouts/stores/workouts'
import type { Exercise, ExerciseType, WorkoutPlanItemInput } from '@/modules/workouts/types/workout'

interface DraftPlanItem {
  key: string
  exerciseId: string
  setsCount: string
  repsCount: string
  durationSeconds: string
  restSeconds: string
  targetWeightKg: string
  notes: string
}

const route = useRoute()
const router = useRouter()
const householdStore = useHouseholdStore()
const workoutsStore = useWorkoutsStore()
const toast = useToast()

const planId = computed(() =>
  typeof route.params.id === 'string' && route.params.id.trim().length > 0
    ? route.params.id.trim()
    : null
)
const isEditMode = computed(() => planId.value !== null)

const loadingPage = ref(false)
const loadError = ref<string | null>(null)
const saving = ref(false)
const formError = ref<string | null>(null)
const selectedExerciseToAdd = ref('')
const isAiDraft = ref(false)
const aiRemainingToday = ref<number | null>(null)
const aiSafetyNote = ref<string | null>(null)

const form = reactive({
  name: '',
  memberId: '',
  goal: '',
  estimatedDurationMinutes: '',
  description: '',
  isActive: true
})

const items = ref<DraftPlanItem[]>([])

const exerciseById = computed<Record<string, Exercise>>(() => {
  const map: Record<string, Exercise> = {}
  for (const ex of workoutsStore.exercises) {
    map[ex.id] = ex
  }
  return map
})

function nextKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function getItemExerciseType(exerciseId: string): ExerciseType {
  return exerciseById.value[exerciseId]?.exerciseType ?? 'reps_weight'
}

function addExerciseItem(): void {
  const exerciseId = selectedExerciseToAdd.value
  if (!exerciseId) return

  const exercise = exerciseById.value[exerciseId]
  const type = exercise?.exerciseType ?? 'reps_weight'

  items.value.push({
    key: nextKey(),
    exerciseId,
    setsCount: '3',
    repsCount: type === 'duration' ? '' : '10',
    durationSeconds:
      type === 'duration'
        ? String(exercise?.defaultDurationSeconds ?? 45)
        : '',
    restSeconds: '60',
    targetWeightKg: '',
    notes: ''
  })

  selectedExerciseToAdd.value = ''
}

function moveItem(index: number, direction: -1 | 1): void {
  const targetIndex = index + direction
  if (targetIndex < 0 || targetIndex >= items.value.length) return
  const next = [...items.value]
  const current = next[index]
  const swap = next[targetIndex]
  if (!current || !swap) return
  next[index] = swap
  next[targetIndex] = current
  items.value = next
}

function removeItem(index: number): void {
  items.value = items.value.filter((_, idx) => idx !== index)
}

function parseOptionalInt(raw: string | number | null | undefined): number | null {
  const trimmed = String(raw ?? '').trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  return Number.isInteger(num) ? num : NaN
}

function parseOptionalDecimal(raw: string | number | null | undefined): number | null {
  const trimmed = String(raw ?? '').trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  return Number.isFinite(num) ? num : NaN
}

async function loadPageData(): Promise<void> {
  if (!householdStore.family?.id) return
  loadingPage.value = true
  loadError.value = null

  try {
    if (!workoutsStore.loaded) {
      await workoutsStore.loadOverview()
    }

    if (planId.value) {
      isAiDraft.value = false
      aiRemainingToday.value = null
      aiSafetyNote.value = null
      const detail = await workoutsStore.getPlanDetail(planId.value)
      if (!detail) {
        loadError.value = 'Program latihan tidak ditemukan atau sudah dihapus.'
        return
      }

      form.name = detail.name
      form.memberId = detail.memberId ?? ''
      form.goal = detail.goal ?? ''
      form.estimatedDurationMinutes =
        detail.estimatedDurationMinutes !== null ? String(detail.estimatedDurationMinutes) : ''
      form.description = detail.description ?? ''
      form.isActive = detail.isActive

      items.value = detail.items.map((item) => ({
        key: item.id,
        exerciseId: item.exerciseId,
        setsCount: item.setsCount !== null ? String(item.setsCount) : '',
        repsCount: item.repsCount !== null ? String(item.repsCount) : '',
        durationSeconds: item.durationSeconds !== null ? String(item.durationSeconds) : '',
        restSeconds: item.restSeconds !== null ? String(item.restSeconds) : '',
        targetWeightKg: item.targetWeightKg !== null ? String(item.targetWeightKg) : '',
        notes: item.notes ?? ''
      }))
    } else {
      const pendingAi = consumePendingAiWorkoutPlan()
      if (pendingAi) {
        isAiDraft.value = true
        aiRemainingToday.value = pendingAi.remainingToday
        aiSafetyNote.value = pendingAi.safetyNote
        form.name = pendingAi.name
        form.memberId = pendingAi.memberId ?? ''
        form.goal = pendingAi.goal ?? ''
        form.estimatedDurationMinutes =
          pendingAi.estimatedDurationMinutes !== null
            ? String(pendingAi.estimatedDurationMinutes)
            : ''
        form.description = pendingAi.description ?? ''
        form.isActive = true
        items.value = pendingAi.items.map((item) => ({
          key: nextKey(),
          exerciseId: item.exerciseId,
          setsCount: item.setsCount !== null ? String(item.setsCount) : '',
          repsCount: item.repsCount !== null ? String(item.repsCount) : '',
          durationSeconds: item.durationSeconds !== null ? String(item.durationSeconds) : '',
          restSeconds: item.restSeconds !== null ? String(item.restSeconds) : '',
          targetWeightKg: item.targetWeightKg !== null ? String(item.targetWeightKg) : '',
          notes: item.notes ?? ''
        }))
      }
    }
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : 'Gagal memuat formulir program latihan.'
  } finally {
    loadingPage.value = false
  }
}

onMounted(() => {
  void loadPageData()
})

watch(
  () => householdStore.family?.id,
  (familyId) => {
    if (familyId) {
      void loadPageData()
    }
  }
)

async function handleSubmit(): Promise<void> {
  if (saving.value) return
  formError.value = null

  const trimmedName = form.name.trim()
  if (!trimmedName) {
    formError.value = 'Nama program latihan wajib diisi.'
    return
  }

  const estMinutes = parseOptionalInt(form.estimatedDurationMinutes)
  if (estMinutes !== null && (Number.isNaN(estMinutes) || estMinutes < 0)) {
    formError.value = 'Estimasi durasi harus berupa angka bulat 0 atau lebih.'
    return
  }

  if (items.value.length === 0) {
    formError.value = 'Tambahkan minimal 1 gerakan ke dalam program latihan.'
    return
  }

  const parsedItems: WorkoutPlanItemInput[] = []
  for (let i = 0; i < items.value.length; i += 1) {
    const draft = items.value[i]!
    const type = getItemExerciseType(draft.exerciseId)
    const setsCount = parseOptionalInt(draft.setsCount)
    const repsCount = type === 'duration' ? null : parseOptionalInt(draft.repsCount)
    const durationSeconds = type === 'duration' ? parseOptionalInt(draft.durationSeconds) : null
    const restSeconds = parseOptionalInt(draft.restSeconds)
    const targetWeightKg = type === 'reps_weight' ? parseOptionalDecimal(draft.targetWeightKg) : null

    if (setsCount !== null && (Number.isNaN(setsCount) || setsCount <= 0)) {
      formError.value = `Jumlah set pada gerakan ke-${i + 1} harus lebih dari 0.`
      return
    }
    if (repsCount !== null && (Number.isNaN(repsCount) || repsCount <= 0)) {
      formError.value = `Jumlah repetisi pada gerakan ke-${i + 1} harus lebih dari 0.`
      return
    }
    if (durationSeconds !== null && (Number.isNaN(durationSeconds) || durationSeconds < 0)) {
      formError.value = `Durasi pada gerakan ke-${i + 1} tidak valid.`
      return
    }
    if (restSeconds !== null && (Number.isNaN(restSeconds) || restSeconds < 0)) {
      formError.value = `Waktu istirahat pada gerakan ke-${i + 1} tidak valid.`
      return
    }
    if (targetWeightKg !== null && (Number.isNaN(targetWeightKg) || targetWeightKg < 0)) {
      formError.value = `Target beban pada gerakan ke-${i + 1} tidak valid.`
      return
    }

    parsedItems.push({
      exerciseId: draft.exerciseId,
      setsCount,
      repsCount,
      durationSeconds,
      restSeconds,
      targetWeightKg,
      notes: draft.notes.trim() || null
    })
  }

  saving.value = true
  try {
    const savedId = await workoutsStore.savePlan({
      planId: planId.value,
      memberId: form.memberId || null,
      name: trimmedName,
      description: form.description.trim() || null,
      goal: form.goal.trim() || null,
      estimatedDurationMinutes: estMinutes,
      isActive: form.isActive,
      items: parsedItems
    })
    toast.success(isEditMode.value ? 'Program latihan diperbarui.' : 'Program latihan dibuat.')
    await router.push(`/workout/plans/${savedId}`)
  } catch (err) {
    formError.value = err instanceof Error ? err.message : 'Gagal menyimpan program latihan.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="editor-page">
    <div class="back-row">
      <RouterLink :to="isEditMode ? `/workout/plans/${planId}` : '/workout'" class="back-link">
        <ArrowLeft :size="18" aria-hidden="true" />
        <span>Kembali</span>
      </RouterLink>
    </div>

    <header class="page-head">
      <p class="eyebrow">Workout Keluarga</p>
      <h1 class="page-title">{{ isEditMode ? 'Ubah Program Latihan' : 'Buat Program Latihan' }}</h1>
    </header>

    <LoadingState v-if="loadingPage" message="Memuat formulir program..." />

    <ErrorState
      v-else-if="loadError"
      title="Tidak dapat membuka program"
      :message="loadError"
      retry-label="Coba lagi"
      @retry="loadPageData"
    />

    <EmptyState
      v-else-if="workoutsStore.exercises.length === 0"
      title="Belum ada gerakan di pustaka"
      message="Tambahkan gerakan di Pustaka Gerakan atau minta AI Coach menyusun program beserta gerakannya sekaligus."
      :icon="Dumbbell"
    >
      <div class="empty-actions">
        <RouterLink to="/workout/exercises" class="btn-app btn-app--ghost">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah Gerakan</span>
        </RouterLink>
        <RouterLink to="/workout/ai" class="btn-app btn-app--primary">
          <Sparkles :size="18" aria-hidden="true" />
          <span>Susun dengan AI Coach</span>
        </RouterLink>
      </div>
    </EmptyState>

    <form v-else class="plan-form" @submit.prevent="handleSubmit">
      <AiDraftBanner
        v-if="isAiDraft"
        title="Draf program latihan dari AI siap ditinjau"
        message="Periksa target set, repetisi/durasi, dan urutan gerakan sebelum menyimpan."
        :remaining-today="aiRemainingToday"
      />

      <aside v-if="isAiDraft && aiSafetyNote" class="safety-banner" role="note">
        <AlertTriangle :size="18" aria-hidden="true" />
        <p>{{ aiSafetyNote }}</p>
      </aside>

      <p v-if="formError" class="form-error-banner" role="alert">{{ formError }}</p>

      <section class="form-card">
        <h2 class="section-title">Informasi Program</h2>

        <FormField label="Nama program" required>
          <template #default="{ id }">
            <input
              :id="id"
              v-model="form.name"
              type="text"
              class="form-control"
              placeholder="Contoh: Full Body Pemula, Upper Body Dumbbell"
              maxlength="100"
              required
              :disabled="saving"
            />
          </template>
        </FormField>

        <div class="field-grid">
          <FormField label="Untuk anggota keluarga" hint="Kosongkan bila untuk seluruh keluarga.">
            <template #default="{ id }">
              <select :id="id" v-model="form.memberId" class="form-select" :disabled="saving">
                <option value="">Seluruh Keluarga</option>
                <option v-for="member in householdStore.activeMembers" :key="member.id" :value="member.id">
                  {{ member.displayName }}
                </option>
              </select>
            </template>
          </FormField>

          <FormField label="Estimasi durasi (menit)">
            <template #default="{ id }">
              <input
                :id="id"
                v-model="form.estimatedDurationMinutes"
                type="number"
                min="0"
                step="5"
                class="form-control"
                placeholder="Contoh: 30"
                :disabled="saving"
              />
            </template>
          </FormField>
        </div>

        <FormField label="Tujuan program">
          <template #default="{ id }">
            <input
              :id="id"
              v-model="form.goal"
              type="text"
              class="form-control"
              placeholder="Contoh: Meningkatkan kebugaran harian & kekuatan otot"
              maxlength="120"
              :disabled="saving"
            />
          </template>
        </FormField>

        <FormField label="Deskripsi / catatan umum">
          <template #default="{ id }">
            <textarea
              :id="id"
              v-model="form.description"
              rows="2"
              class="form-control"
              placeholder="Catatan pemanasan, intensitas, atau pengingat lainnya..."
              :disabled="saving"
            />
          </template>
        </FormField>

        <label class="active-checkbox">
          <input v-model="form.isActive" type="checkbox" :disabled="saving" />
          <span>Program aktif (tampil di daftar utama & siap dijadwalkan)</span>
        </label>
      </section>

      <section class="form-card">
        <div class="section-head">
          <div>
            <h2 class="section-title">Daftar Gerakan ({{ items.length }})</h2>
            <p class="section-hint">
              Kolom target otomatis menyesuaikan tipe setiap gerakan (beban, repetisi, atau durasi).
            </p>
          </div>
        </div>

        <div class="picker-row">
          <label for="exercise-picker" class="sr-only">Pilih gerakan untuk ditambahkan</label>
          <select
            id="exercise-picker"
            v-model="selectedExerciseToAdd"
            class="form-select"
            :disabled="saving"
          >
            <option value="">Pilih gerakan dari pustaka...</option>
            <option v-for="ex in workoutsStore.exercises" :key="ex.id" :value="ex.id">
              {{ ex.name }} ({{ getExerciseTypeShortLabel(ex.exerciseType) }})
            </option>
          </select>
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="saving || !selectedExerciseToAdd"
            @click="addExerciseItem"
          >
            <Plus :size="18" aria-hidden="true" />
            <span>Tambahkan</span>
          </button>
        </div>

        <p v-if="items.length === 0" class="items-empty">
          Belum ada gerakan dipilih. Pilih gerakan di atas lalu klik Tambahkan.
        </p>

        <ol v-else class="items-list">
          <li v-for="(item, index) in items" :key="item.key" class="item-card">
            <div class="item-card__head">
              <div class="item-card__title">
                <span class="item-order">{{ index + 1 }}</span>
                <div>
                  <strong>{{ exerciseById[item.exerciseId]?.name ?? 'Gerakan' }}</strong>
                  <span class="item-type-tag">
                    {{ getExerciseTypeShortLabel(getItemExerciseType(item.exerciseId)) }}
                  </span>
                </div>
              </div>

              <div class="item-card__controls">
                <button
                  type="button"
                  class="btn-icon"
                  aria-label="Pindah ke atas"
                  :disabled="saving || index === 0"
                  @click="moveItem(index, -1)"
                >
                  <ArrowUp :size="16" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="btn-icon"
                  aria-label="Pindah ke bawah"
                  :disabled="saving || index === items.length - 1"
                  @click="moveItem(index, 1)"
                >
                  <ArrowDown :size="16" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="btn-icon btn-icon--danger"
                  aria-label="Hapus gerakan dari program"
                  :disabled="saving"
                  @click="removeItem(index)"
                >
                  <Trash2 :size="16" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div class="item-targets">
              <label class="mini-field">
                <span>Set</span>
                <input
                  v-model="item.setsCount"
                  type="number"
                  min="1"
                  class="form-control"
                  placeholder="3"
                  :disabled="saving"
                />
              </label>

              <label v-if="getItemExerciseType(item.exerciseId) !== 'duration'" class="mini-field">
                <span>Repetisi</span>
                <input
                  v-model="item.repsCount"
                  type="number"
                  min="1"
                  class="form-control"
                  placeholder="12"
                  :disabled="saving"
                />
              </label>

              <label v-if="getItemExerciseType(item.exerciseId) === 'reps_weight'" class="mini-field">
                <span>Beban (kg)</span>
                <input
                  v-model="item.targetWeightKg"
                  type="number"
                  min="0"
                  step="0.5"
                  class="form-control"
                  placeholder="Opsional"
                  :disabled="saving"
                />
              </label>

              <label v-if="getItemExerciseType(item.exerciseId) === 'duration'" class="mini-field">
                <span>Durasi (dtk)</span>
                <input
                  v-model="item.durationSeconds"
                  type="number"
                  min="0"
                  step="5"
                  class="form-control"
                  placeholder="45"
                  :disabled="saving"
                />
              </label>

              <label class="mini-field">
                <span>Istirahat (dtk)</span>
                <input
                  v-model="item.restSeconds"
                  type="number"
                  min="0"
                  step="5"
                  class="form-control"
                  placeholder="60"
                  :disabled="saving"
                />
              </label>
            </div>

            <label class="mini-field mini-field--notes">
              <span>Catatan gerakan (opsional)</span>
              <input
                v-model="item.notes"
                type="text"
                class="form-control"
                placeholder="Contoh: Tempo lambat saat turun"
                maxlength="160"
                :disabled="saving"
              />
            </label>
          </li>
        </ol>
      </section>

      <footer class="form-footer">
        <RouterLink
          :to="isEditMode ? `/workout/plans/${planId}` : '/workout'"
          class="btn-app btn-app--ghost"
        >
          Batal
        </RouterLink>
        <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
          <LoaderCircle v-if="saving" class="spin" :size="18" aria-hidden="true" />
          <Save v-else :size="18" aria-hidden="true" />
          <span>{{ isEditMode ? 'Simpan Perubahan' : 'Simpan Program' }}</span>
        </button>
      </footer>
    </form>
  </section>
</template>

<style scoped>
.editor-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.back-link {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-primary-strong);
}

.page-title {
  font-size: var(--text-2xl);
  margin-top: var(--space-1);
}

.plan-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.form-error-banner {
  padding: var(--space-3) var(--space-4);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
}

.empty-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
}

.safety-banner {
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

.form-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.section-title {
  font-size: var(--text-lg);
}

.section-hint,
.items-empty {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  margin-top: 2px;
}

.field-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

@media (min-width: 600px) {
  .field-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.form-control,
.form-select {
  min-height: var(--touch-target);
  border-radius: var(--radius-md);
  border-color: var(--color-border-strong);
}

.active-checkbox {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-heading);
}

.picker-row {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

@media (min-width: 560px) {
  .picker-row {
    flex-direction: row;
  }

  .picker-row .form-select {
    flex: 1;
  }
}

.items-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.item-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.item-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.item-card__title {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 0;
}

.item-order {
  display: inline-grid;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  flex: 0 0 1.75rem;
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-radius: var(--radius-pill);
}

.item-type-tag {
  margin-left: var(--space-2);
  padding: 2px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-pill);
}

.item-card__controls {
  display: flex;
  gap: var(--space-1);
}

.btn-icon {
  display: inline-grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
}

.btn-icon:hover:not(:disabled) {
  color: var(--color-primary-strong);
  border-color: var(--color-primary-strong);
}

.btn-icon--danger:hover:not(:disabled) {
  color: var(--color-danger);
  border-color: var(--color-danger);
  background: var(--color-danger-soft);
}

.item-targets {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-2);
}

@media (min-width: 640px) {
  .item-targets {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.mini-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.mini-field .form-control {
  min-height: 2.5rem;
  font-size: var(--text-sm);
  background: var(--color-surface);
}

.form-footer {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-2);
}

@media (min-width: 480px) {
  .form-footer {
    flex-direction: row;
    justify-content: flex-end;
  }
}

.spin {
  animation: workout-spin 0.9s linear infinite;
}

@keyframes workout-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
