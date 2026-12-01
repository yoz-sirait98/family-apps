<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Dumbbell,
  Sparkles
} from 'lucide-vue-next'
import AiActionButton from '@/components/common/AiActionButton.vue'
import AiDraftBanner from '@/components/common/AiDraftBanner.vue'
import WorkoutSubNav from '@/modules/workouts/components/WorkoutSubNav.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import {
  formatPlanItemTarget,
  getExerciseTypeShortLabel
} from '@/modules/workouts/services/workoutService'
import {
  resolveAiPlanToHandoff,
  setPendingAiWorkoutPlan,
  toExerciseInput,
  workoutAiService,
  type AiExerciseDraft,
  type AiWorkoutPlanDraft
} from '@/modules/workouts/services/workoutAiService'
import { useWorkoutsStore } from '@/modules/workouts/stores/workouts'
import { EXERCISE_TYPES } from '@/modules/workouts/types/workout'
import { isBrowserOffline } from '@/services/aiService'

const router = useRouter()
const householdStore = useHouseholdStore()
const workoutsStore = useWorkoutsStore()
const toast = useToast()

const activeMode = ref<'plan_builder' | 'exercise_pack'>('plan_builder')
const remainingToday = ref<number | null>(null)
const isOffline = computed(() => isBrowserOffline())

// Mode 1: AI Plan Builder
const selectedMemberId = ref('')
const goal = ref('Kebugaran harian & kekuatan seluruh tubuh')
const durationMinutes = ref(30)
const level = ref('Pemula - Menengah')
const equipment = ref('Tanpa alat (Bodyweight)')
const constraints = ref('')
const generatingPlan = ref(false)
const openingPlanEditor = ref(false)
const generatedPlan = ref<AiWorkoutPlanDraft | null>(null)

const GOAL_PRESETS = [
  'Kebugaran harian & kekuatan seluruh tubuh',
  'Bentuk otot tubuh atas (Upper Body)',
  'Kaki & Core stabil',
  'Kardio ringan pembakar kalori di rumah',
  'Mobilitas, peregangan & anti pegal duduk'
]

// Mode 2: AI Exercise Generator / Importer
const exercisePrompt = ref('')
const exerciseCount = ref(6)
const selectedCategoryId = ref('')
const generatingExercises = ref(false)
const savingExercises = ref(false)
const exerciseDrafts = ref<Array<AiExerciseDraft & { selected: boolean }>>([])

const EXERCISE_PACK_PRESETS = [
  'Gerakan bodyweight pemula di rumah tanpa alat',
  'Latihan seluruh tubuh dengan sepasang dumbbell',
  'Peregangan pagi & pelepasan tegang punggung/bahu',
  'Latihan core & perut ramah pinggang tanpa sit-up ekstrem'
]

onMounted(() => {
  if (householdStore.family?.id && !workoutsStore.loaded && !workoutsStore.loading) {
    void workoutsStore.loadOverview()
  }
})

const selectedMemberName = computed(() => {
  if (!selectedMemberId.value) return null
  return (
    householdStore.activeMembers.find((m) => m.id === selectedMemberId.value)?.displayName ?? null
  )
})

async function handleGeneratePlan(): Promise<void> {
  const familyId = householdStore.family?.id
  if (!familyId) return
  if (!goal.value.trim()) {
    toast.error('Tujuan latihan wajib diisi.')
    return
  }

  generatingPlan.value = true
  try {
    const res = await workoutAiService.generatePlan(familyId, {
      memberName: selectedMemberName.value,
      goal: goal.value,
      durationMinutes: durationMinutes.value,
      level: level.value,
      equipment: equipment.value,
      constraints: constraints.value
    })
    generatedPlan.value = res.data.plan
    remainingToday.value = res.meta.remainingToday
    toast.success('Program latihan AI siap ditinjau.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyusun program latihan.')
  } finally {
    generatingPlan.value = false
  }
}

async function handleOpenPlanInEditor(): Promise<void> {
  if (!generatedPlan.value || openingPlanEditor.value) return
  openingPlanEditor.value = true
  try {
    if (!workoutsStore.loaded) {
      await workoutsStore.loadOverview()
    }
    const { handoff, createdExercisesCount } = await resolveAiPlanToHandoff(generatedPlan.value, {
      memberId: selectedMemberId.value || null,
      remainingToday: remainingToday.value,
      existingExercises: workoutsStore.exercises,
      saveManyExercises: (inputs) => workoutsStore.saveManyExercises(inputs)
    })

    if (createdExercisesCount > 0) {
      toast.success(
        `${createdExercisesCount} gerakan baru otomatis ditambahkan ke Pustaka Gerakan.`
      )
    }

    setPendingAiWorkoutPlan(handoff)
    await router.push({ path: '/workout/plans/new', query: { from: 'ai' } })
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyiapkan editor program latihan.')
  } finally {
    openingPlanEditor.value = false
  }
}

async function handleGenerateExercises(): Promise<void> {
  const familyId = householdStore.family?.id
  if (!familyId) return
  if (!exercisePrompt.value.trim()) {
    toast.error('Tuliskan kebutuhan gerakan atau pilih salah satu contoh di atas.')
    return
  }

  generatingExercises.value = true
  try {
    const res = await workoutAiService.generateExercises(familyId, {
      promptText: exercisePrompt.value,
      count: exerciseCount.value
    })
    remainingToday.value = res.meta.remainingToday
    if (res.data.exercises.length === 0) {
      toast.error('Semua gerakan yang cocok sudah ada di Pustaka Gerakan Anda.')
      return
    }
    exerciseDrafts.value = res.data.exercises.map((item) => ({ ...item, selected: true }))
    toast.success(`AI menyiapkan ${res.data.exercises.length} gerakan baru.`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghasilkan daftar gerakan.')
  } finally {
    generatingExercises.value = false
  }
}

async function handleSaveSelectedExercises(): Promise<void> {
  const chosen = exerciseDrafts.value.filter(
    (item) => item.selected && item.name.trim().length > 0
  )
  if (chosen.length === 0) {
    toast.error('Pilih minimal 1 gerakan untuk disimpan.')
    return
  }

  savingExercises.value = true
  try {
    const categoryId = selectedCategoryId.value || null
    const inputs = chosen.map((draft) => toExerciseInput(draft, categoryId))
    await workoutsStore.saveManyExercises(inputs)
    toast.success(`${inputs.length} gerakan berhasil disimpan ke Pustaka Gerakan.`)
    exerciseDrafts.value = []
    exercisePrompt.value = ''
    await router.push('/workout/exercises')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan gerakan.')
  } finally {
    savingExercises.value = false
  }
}
</script>

<template>
  <div class="workout-ai-page">
    <WorkoutSubNav />

    <header class="ai-head">
      <h1>AI Workout Coach</h1>
      <p>
        Susun program latihan sesuai kondisi &amp; alat di rumah, atau isi Pustaka Gerakan dengan cepat.
      </p>
    </header>

    <div class="mode-switch" role="tablist" aria-label="Pilih mode AI workout">
      <button
        type="button"
        role="tab"
        class="mode-pill"
        :class="{ 'is-active': activeMode === 'plan_builder' }"
        :aria-selected="activeMode === 'plan_builder'"
        @click="activeMode = 'plan_builder'"
      >
        <Sparkles :size="16" aria-hidden="true" />
        <span>Susun Program Latihan</span>
      </button>
      <button
        type="button"
        role="tab"
        class="mode-pill"
        :class="{ 'is-active': activeMode === 'exercise_pack' }"
        :aria-selected="activeMode === 'exercise_pack'"
        @click="activeMode = 'exercise_pack'"
      >
        <Dumbbell :size="16" aria-hidden="true" />
        <span>Isi Pustaka Gerakan</span>
      </button>
    </div>

    <!-- MODE 1: AI Plan Builder -->
    <template v-if="activeMode === 'plan_builder'">
      <section class="panel-card">
        <h2>Parameter Program</h2>

        <div class="preset-chips" aria-label="Contoh tujuan latihan">
          <button
            v-for="preset in GOAL_PRESETS"
            :key="preset"
            type="button"
            class="preset-chip"
            :class="{ 'is-active': goal === preset }"
            @click="goal = preset"
          >
            {{ preset }}
          </button>
        </div>

        <div>
          <label class="field-label" for="ai-plan-goal">Tujuan latihan *</label>
          <input
            id="ai-plan-goal"
            v-model="goal"
            type="text"
            class="app-input"
            maxlength="160"
            placeholder="Mis. Kuatkan punggung & bahu di rumah"
          />
        </div>

        <div class="field-grid">
          <div>
            <label class="field-label" for="ai-plan-member">Peserta</label>
            <select id="ai-plan-member" v-model="selectedMemberId" class="app-input">
              <option value="">Seluruh Keluarga</option>
              <option v-for="m in householdStore.activeMembers" :key="m.id" :value="m.id">
                {{ m.displayName }}
              </option>
            </select>
          </div>

          <div>
            <label class="field-label" for="ai-plan-duration">Durasi target</label>
            <select id="ai-plan-duration" v-model.number="durationMinutes" class="app-input">
              <option :value="15">15 menit (cepat)</option>
              <option :value="20">20 menit</option>
              <option :value="30">30 menit</option>
              <option :value="45">45 menit</option>
              <option :value="60">60 menit</option>
            </select>
          </div>

          <div>
            <label class="field-label" for="ai-plan-level">Tingkat kemampuan</label>
            <select id="ai-plan-level" v-model="level" class="app-input">
              <option value="Pemula">Pemula</option>
              <option value="Pemula - Menengah">Pemula - Menengah</option>
              <option value="Menengah">Menengah</option>
              <option value="Lanjutan">Lanjutan</option>
            </select>
          </div>
        </div>

        <div class="field-grid field-grid--two">
          <div>
            <label class="field-label" for="ai-plan-eq">Peralatan tersedia</label>
            <input
              id="ai-plan-eq"
              v-model="equipment"
              type="text"
              class="app-input"
              placeholder="Mis. Tanpa alat, Matras, Dumbbell 5kg"
            />
          </div>

          <div>
            <label class="field-label" for="ai-plan-constraints">Catatan / batasan fisik (opsional)</label>
            <input
              id="ai-plan-constraints"
              v-model="constraints"
              type="text"
              class="app-input"
              placeholder="Mis. Hindari lompat karena lutut sensitif"
            />
          </div>
        </div>

        <p class="library-hint">
          Pustaka keluarga saat ini memiliki <strong>{{ workoutsStore.exercises.length }}</strong> gerakan.
          AI akan mengutamakan gerakan di pustaka Anda dan melengkapi gerakan baru bila diperlukan.
        </p>

        <div class="panel-footer">
          <AiActionButton
            label="Susun Program dengan AI"
            loading-label="Merancang program latihan..."
            :loading="generatingPlan"
            :offline="isOffline"
            @click="handleGeneratePlan"
          />
        </div>
      </section>

      <!-- Preview Program Hasil AI -->
      <section v-if="generatedPlan" class="results-section" aria-label="Hasil rancangan program AI">
        <AiDraftBanner
          title="Draf program latihan dari AI"
          message="Klik 'Buka di Editor & Simpan' untuk meninjau target set/repetisi sebelum disimpan."
          :remaining-today="remainingToday"
        />

        <aside v-if="generatedPlan.safetyNote" class="safety-note" role="note">
          <AlertTriangle :size="18" aria-hidden="true" />
          <p>{{ generatedPlan.safetyNote }}</p>
        </aside>

        <article class="plan-preview-card">
          <div class="plan-preview__head">
            <div>
              <h3>{{ generatedPlan.name }}</h3>
              <p v-if="generatedPlan.goal" class="plan-preview__goal">{{ generatedPlan.goal }}</p>
            </div>
            <span v-if="generatedPlan.estimatedDurationMinutes" class="duration-pill">
              <Clock :size="14" aria-hidden="true" />
              ±{{ generatedPlan.estimatedDurationMinutes }} menit
            </span>
          </div>

          <p v-if="generatedPlan.description" class="plan-preview__desc">
            {{ generatedPlan.description }}
          </p>

          <ol class="preview-items">
            <li v-for="(item, idx) in generatedPlan.items" :key="idx" class="preview-item">
              <span class="preview-item__num">{{ idx + 1 }}</span>
              <div class="preview-item__body">
                <div class="preview-item__title-row">
                  <strong>{{ item.exerciseName }}</strong>
                  <span class="badge-pill">{{ getExerciseTypeShortLabel(item.exerciseType) }}</span>
                  <span
                    class="badge-pill"
                    :class="item.existingExerciseId ? 'badge-pill--lib' : 'badge-pill--new'"
                  >
                    {{ item.existingExerciseId ? 'Dari Pustaka' : 'Gerakan Baru' }}
                  </span>
                </div>
                <p class="preview-item__target">{{ formatPlanItemTarget(item) }}</p>
                <p v-if="item.notes" class="preview-item__notes">{{ item.notes }}</p>
              </div>
            </li>
          </ol>

          <div class="panel-footer">
            <button
              type="button"
              class="btn-app btn-app--primary"
              :disabled="openingPlanEditor"
              @click="handleOpenPlanInEditor"
            >
              <span>{{ openingPlanEditor ? 'Menyiapkan editor...' : 'Buka di Editor & Simpan' }}</span>
              <ArrowRight :size="16" aria-hidden="true" />
            </button>
          </div>
        </article>
      </section>
    </template>

    <!-- MODE 2: AI Exercise Generator / Importer -->
    <template v-else>
      <section class="panel-card">
        <h2>Isi Pustaka Gerakan dengan AI</h2>
        <p class="panel-desc">
          Ketik paket latihan yang ingin ditambahkan atau tempel catatan gerakan dari artikel/video olahraga.
        </p>

        <div class="preset-chips" aria-label="Contoh paket gerakan">
          <button
            v-for="preset in EXERCISE_PACK_PRESETS"
            :key="preset"
            type="button"
            class="preset-chip"
            :class="{ 'is-active': exercisePrompt === preset }"
            @click="exercisePrompt = preset"
          >
            {{ preset }}
          </button>
        </div>

        <div>
          <label class="field-label" for="ai-ex-prompt">Kebutuhan gerakan atau teks latihan *</label>
          <textarea
            id="ai-ex-prompt"
            v-model="exercisePrompt"
            rows="3"
            class="app-input"
            placeholder="Contoh: 6 gerakan latihan kaki & glutes di rumah pakai dumbbell"
          />
        </div>

        <div class="field-grid field-grid--two">
          <div>
            <label class="field-label" for="ai-ex-count">Jumlah gerakan</label>
            <select id="ai-ex-count" v-model.number="exerciseCount" class="app-input">
              <option :value="4">4 gerakan</option>
              <option :value="6">6 gerakan</option>
              <option :value="8">8 gerakan</option>
              <option :value="10">10 gerakan</option>
            </select>
          </div>

          <div>
            <label class="field-label" for="ai-ex-cat">Masukkan ke kategori (opsional)</label>
            <select id="ai-ex-cat" v-model="selectedCategoryId" class="app-input">
              <option value="">Tanpa kategori</option>
              <option v-for="cat in workoutsStore.categories" :key="cat.id" :value="cat.id">
                {{ cat.name }}
              </option>
            </select>
          </div>
        </div>

        <div class="panel-footer">
          <AiActionButton
            label="Buat Daftar Gerakan"
            loading-label="Menyiapkan daftar gerakan..."
            :loading="generatingExercises"
            :offline="isOffline"
            @click="handleGenerateExercises"
          />
        </div>
      </section>

      <section v-if="exerciseDrafts.length > 0" class="results-section">
        <AiDraftBanner
          title="Daftar gerakan AI siap disimpan"
          message="Centang gerakan yang ingin dimasukkan ke Pustaka Gerakan keluarga."
          :remaining-today="remainingToday"
        />

        <ul class="ex-draft-list">
          <li v-for="(draft, idx) in exerciseDrafts" :key="idx" class="ex-draft-card">
            <label class="ex-draft__check">
              <input v-model="draft.selected" type="checkbox" />
              <span class="sr-only">Pilih {{ draft.name }}</span>
            </label>

            <div class="ex-draft__body">
              <div class="ex-draft__row">
                <input v-model="draft.name" type="text" class="app-input" aria-label="Nama gerakan" />
                <select v-model="draft.exerciseType" class="app-input" aria-label="Tipe gerakan">
                  <option v-for="opt in EXERCISE_TYPES" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </select>
              </div>
              <p class="ex-draft__meta">
                <span>Otot: {{ draft.muscleGroup || '-' }}</span>
                <span>· Alat: {{ draft.equipment || 'Tanpa alat' }}</span>
              </p>
              <p v-if="draft.instructions" class="ex-draft__inst">{{ draft.instructions }}</p>
            </div>
          </li>
        </ul>

        <div class="panel-footer">
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="savingExercises"
            @click="exerciseDrafts = []"
          >
            Batal
          </button>
          <button
            type="button"
            class="btn-app btn-app--primary"
            :disabled="savingExercises"
            @click="handleSaveSelectedExercises"
          >
            <Check :size="18" aria-hidden="true" />
            <span>{{ savingExercises ? 'Menyimpan...' : 'Simpan ke Pustaka Gerakan' }}</span>
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.workout-ai-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.ai-head h1 {
  font-size: var(--text-2xl);
}

.ai-head p {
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

.panel-card h2 {
  font-size: var(--text-lg);
}

.panel-desc,
.library-hint {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.preset-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.preset-chip {
  padding: var(--space-1) var(--space-3);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
}

.preset-chip.is-active {
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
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

.field-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.panel-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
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

.plan-preview-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.plan-preview__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
}

.plan-preview__head h3 {
  font-size: var(--text-xl);
}

.plan-preview__goal {
  margin-top: 2px;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-primary-strong);
}

.duration-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px var(--space-3);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-pill);
}

.plan-preview__desc {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.preview-items {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.preview-item {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3);
  background: var(--color-surface-muted);
  border-radius: var(--radius-md);
}

.preview-item__num {
  display: inline-grid;
  place-items: center;
  width: 1.65rem;
  height: 1.65rem;
  flex: 0 0 1.65rem;
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-radius: var(--radius-pill);
}

.preview-item__body {
  flex: 1;
  min-width: 0;
}

.preview-item__title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.badge-pill {
  padding: 1px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-primary-strong);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
}

.badge-pill--lib {
  color: var(--color-success);
  background: var(--color-success-soft);
  border-color: transparent;
}

.badge-pill--new {
  color: var(--color-warning-icon);
  background: var(--tone-butter);
  border-color: transparent;
}

.preview-item__target {
  margin-top: 2px;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.preview-item__notes {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.ex-draft-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.ex-draft-card {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.ex-draft__check {
  padding-top: var(--space-2);
}

.ex-draft__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.ex-draft__row {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-2);
}

.ex-draft__meta,
.ex-draft__inst {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

@media (min-width: 640px) {
  .field-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .field-grid--two,
  .ex-draft__row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
