<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { CalendarCheck, Check, Droplet, Trash2 } from 'lucide-vue-next'
import {
  CYCLE_FLOWS,
  CYCLE_MOODS,
  CYCLE_SYMPTOMS,
  type CycleDayLog,
  type CycleFlow,
  type CycleMood,
  type CyclePeriod,
  type CyclePrediction,
  type CycleSymptom,
  type SaveCycleDayLogInput
} from '@/modules/cycle/types/cycle'
import {
  addDays,
  formatDateRange,
  formatFullDate,
  getDayFlags
} from '@/modules/cycle/services/cycleService'

const props = defineProps<{
  selectedIso: string
  periods: CyclePeriod[]
  prediction: CyclePrediction
  logs: CycleDayLog[]
  saving: boolean
}>()

const emit = defineEmits<{
  'start-period': [dateIso: string]
  'end-period': [periodId: string, dateIso: string]
  'save-log': [payload: SaveCycleDayLogInput]
  'delete-log': [logId: string]
}>()

const flowId = useId()
const painId = useId()
const moodId = useId()
const notesId = useId()

const flags = computed(() =>
  getDayFlags(props.selectedIso, props.periods, props.prediction, props.logs)
)

const existingLog = computed(
  () => props.logs.find((log) => log.logDate === props.selectedIso) ?? null
)

const periodContaining = computed(() => {
  const expectedDays = props.prediction.averagePeriodLength
  return (
    props.periods.find((period) => {
      if (props.selectedIso < period.startedOn) return false
      if (period.endedOn) return props.selectedIso <= period.endedOn
      return props.selectedIso <= addDays(period.startedOn, expectedDays - 1)
    }) ?? null
  )
})

const openPeriodToEnd = computed(() => {
  const candidates = props.periods.filter(
    (period) => !period.endedOn && period.startedOn <= props.selectedIso
  )
  return candidates.length > 0 ? candidates[candidates.length - 1]! : null
})

const canStartPeriod = computed(
  () =>
    !flags.value.isFuture &&
    periodContaining.value === null &&
    !props.periods.some((period) => period.startedOn === props.selectedIso)
)

const canEndPeriod = computed(() => openPeriodToEnd.value !== null && !flags.value.isFuture)

const openPeriodId = computed(() => openPeriodToEnd.value?.id ?? null)

const flowValue = ref<CycleFlow | ''>('')
const painValue = ref(0)
const moodValue = ref<CycleMood | ''>('')
const symptomsValue = ref<CycleSymptom[]>([])
const notesValue = ref('')
const formError = ref<string | null>(null)

function syncFromLog(): void {
  const log = existingLog.value
  flowValue.value = log?.flow ?? ''
  painValue.value = log?.painLevel ?? 0
  moodValue.value = log?.mood ?? ''
  symptomsValue.value = log?.symptoms ? [...log.symptoms] : []
  notesValue.value = log?.notes ?? ''
  formError.value = null
}

watch([() => props.selectedIso, () => existingLog.value?.id], syncFromLog, { immediate: true })

function toggleSymptom(symptom: CycleSymptom, checked: boolean): void {
  symptomsValue.value = checked
    ? [...symptomsValue.value.filter((item) => item !== symptom), symptom]
    : symptomsValue.value.filter((item) => item !== symptom)
}

function handleSymptomChange(symptom: CycleSymptom, event: Event): void {
  toggleSymptom(symptom, (event.target as HTMLInputElement).checked)
}

function submitLog(): void {
  if (flags.value.isFuture) {
    formError.value = 'Catatan hanya bisa diisi untuk hari ini atau tanggal sebelumnya.'
    return
  }
  const notes = notesValue.value.trim()
  const hasContent =
    flowValue.value !== '' ||
    moodValue.value !== '' ||
    painValue.value > 0 ||
    symptomsValue.value.length > 0 ||
    notes.length > 0

  if (!hasContent) {
    formError.value = 'Isi minimal satu catatan agar tersimpan.'
    return
  }

  const orderedSymptoms = CYCLE_SYMPTOMS.map((option) => option.value).filter((value) =>
    symptomsValue.value.includes(value)
  )

  formError.value = null
  emit('save-log', {
    logDate: props.selectedIso,
    flow: flowValue.value === '' ? null : flowValue.value,
    painLevel: painValue.value,
    mood: moodValue.value === '' ? null : moodValue.value,
    notes: notes || null,
    symptoms: orderedSymptoms
  })
}
</script>

<template>
  <section class="day-panel" aria-labelledby="day-panel-title">
    <header class="day-panel__head">
      <div>
        <h2 id="day-panel-title" class="day-panel__title">{{ formatFullDate(selectedIso) }}</h2>
        <p v-if="periodContaining" class="day-panel__meta">
          Haid tercatat:
          {{ formatDateRange(periodContaining.startedOn, periodContaining.endedOn ?? selectedIso) }}
          <template v-if="!periodContaining.endedOn">(belum ditutup)</template>
        </p>
        <p v-else class="day-panel__meta">Belum ada haid tercatat pada tanggal ini.</p>
      </div>

      <ul class="day-chips" aria-label="Status tanggal terpilih">
        <li v-if="flags.inLoggedPeriod" class="day-chip day-chip--period">
          <Droplet :size="14" aria-hidden="true" /> Hari haid
        </li>
        <li v-else-if="flags.isPredictedPeriod" class="day-chip day-chip--predicted">Perkiraan haid</li>
        <li v-if="flags.isFertile" class="day-chip day-chip--fertile">Masa subur (perkiraan)</li>
        <li v-if="flags.isOvulation" class="day-chip day-chip--ovulation">Perkiraan ovulasi</li>
        <li v-if="flags.hasLog" class="day-chip day-chip--log">Ada catatan gejala</li>
        <li v-if="flags.isFuture" class="day-chip day-chip--future">Tanggal mendatang</li>
      </ul>
    </header>

    <div class="day-actions">
      <button
        v-if="canStartPeriod"
        type="button"
        class="btn-app btn-app--primary"
        :disabled="saving"
        @click="emit('start-period', selectedIso)"
      >
        <Droplet :size="18" aria-hidden="true" />
        <span>{{ saving ? 'Menyimpan...' : 'Catat haid mulai tanggal ini' }}</span>
      </button>

      <button
        v-if="canEndPeriod"
        type="button"
        class="btn-app btn-app--ghost"
        :disabled="saving"
        @click="emit('end-period', openPeriodId ?? '', selectedIso)"
      >
        <CalendarCheck :size="18" aria-hidden="true" />
        <span>Tandai haid selesai di tanggal ini</span>
      </button>

      <p v-if="flags.isFuture" class="day-note">
        Tanggal mendatang hanya menampilkan perkiraan. Catatan bisa diisi saat hari itu tiba.
      </p>
    </div>

    <form class="day-form" @submit.prevent="submitLog">
      <div class="day-form__grid">
        <div class="day-field">
          <label class="day-label" :for="flowId">Aliran haid</label>
          <select :id="flowId" v-model="flowValue" class="day-input" :disabled="flags.isFuture || saving">
            <option value="">Tidak diisi</option>
            <option v-for="option in CYCLE_FLOWS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </div>

        <div class="day-field">
          <label class="day-label" :for="moodId">Suasana hati</label>
          <select :id="moodId" v-model="moodValue" class="day-input" :disabled="flags.isFuture || saving">
            <option value="">Tidak diisi</option>
            <option v-for="option in CYCLE_MOODS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </div>

        <div class="day-field">
          <label class="day-label" :for="painId">Tingkat nyeri</label>
          <div class="pain-row">
            <input
              :id="painId"
              v-model.number="painValue"
              type="range"
              min="0"
              max="10"
              step="1"
              class="pain-range"
              :disabled="flags.isFuture || saving"
              aria-describedby="pain-value"
            />
            <output id="pain-value" class="pain-value">{{ painValue }} / 10</output>
          </div>
        </div>
      </div>

      <fieldset class="symptom-fieldset" :disabled="flags.isFuture || saving">
        <legend class="day-label">Gejala yang dirasakan</legend>
        <div class="symptom-grid">
          <label v-for="option in CYCLE_SYMPTOMS" :key="option.value" class="symptom-option">
            <input
              type="checkbox"
              :checked="symptomsValue.includes(option.value)"
              @change="handleSymptomChange(option.value, $event)"
            />
            <span>{{ option.label }}</span>
          </label>
        </div>
      </fieldset>

      <div class="day-field">
        <label class="day-label" :for="notesId">Catatan tambahan (opsional)</label>
        <textarea
          :id="notesId"
          v-model="notesValue"
          rows="2"
          class="day-input"
          :disabled="flags.isFuture || saving"
          placeholder="Mis. nyeri menjalar ke pinggang, tidur kurang nyaman"
        ></textarea>
      </div>

      <p v-if="formError" class="day-error" role="alert">{{ formError }}</p>

      <div class="day-form__footer">
        <button
          v-if="existingLog"
          type="button"
          class="btn-app btn-app--ghost day-delete"
          :disabled="saving"
          @click="emit('delete-log', existingLog.id)"
        >
          <Trash2 :size="18" aria-hidden="true" />
          <span>Hapus catatan tanggal ini</span>
        </button>

        <button type="submit" class="btn-app btn-app--primary" :disabled="flags.isFuture || saving">
          <Check :size="18" aria-hidden="true" />
          <span>{{ saving ? 'Menyimpan...' : existingLog ? 'Simpan perubahan' : 'Simpan catatan' }}</span>
        </button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.day-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.day-panel__head {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.day-panel__title {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.day-panel__meta {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.day-chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.day-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: 2px var(--space-2);
  font-size: var(--text-xs);
  font-weight: 700;
  border-radius: var(--radius-pill);
}

.day-chip--period {
  color: var(--color-cycle-strong);
  background: var(--color-cycle-soft);
}

.day-chip--predicted {
  color: var(--color-cycle-strong);
  background: var(--color-surface);
  border: 1px dashed var(--color-cycle);
}

.day-chip--fertile {
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
}

.day-chip--ovulation {
  color: var(--color-primary-strong);
  background: var(--color-surface);
  border: 1px solid var(--color-primary);
}

.day-chip--log {
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
}

.day-chip--future {
  color: var(--color-warning-icon);
  background: var(--tone-butter);
}

.day-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.day-note {
  flex: 1 1 100%;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.day-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}

.day-form__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.day-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.day-label {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.day-input {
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

textarea.day-input {
  min-height: 4rem;
  resize: vertical;
}

.day-input:disabled {
  color: var(--color-text-muted);
  background: var(--color-disabled-bg);
  border-style: dashed;
}

.pain-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.pain-range {
  flex: 1;
  min-width: 0;
  height: var(--touch-target);
}

.pain-value {
  flex: 0 0 auto;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.symptom-fieldset {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
}

.symptom-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
  gap: var(--space-1);
}

.symptom-option {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  padding: var(--space-1) var(--space-2);
  font-size: var(--text-sm);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.symptom-option:has(input:checked) {
  background: var(--color-cycle-soft);
  border-color: var(--color-cycle);
}

.symptom-option input {
  flex: none;
  width: 1.15rem;
  height: 1.15rem;
  accent-color: var(--color-cycle);
}

.symptom-fieldset:disabled .symptom-option {
  color: var(--color-text-muted);
  background: var(--color-disabled-bg);
  border-style: dashed;
}

.day-error {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger);
}

.day-form__footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

.day-delete {
  color: var(--color-danger-strong);
}

@media (min-width: 640px) {
  .day-form__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
