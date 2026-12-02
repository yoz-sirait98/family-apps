<script setup lang="ts">
import { ref, useId } from 'vue'
import { Check, X } from 'lucide-vue-next'
import { validateMeasurementInput } from '@/modules/health/services/healthService'
import type { HealthMeasurement, HealthMeasurementInput } from '@/modules/health/types/health'
import { getTodayIso } from '@/utils/date'

const props = withDefaults(
  defineProps<{
    initial?: HealthMeasurement | null
    saving?: boolean
  }>(),
  { initial: null, saving: false }
)

const emit = defineEmits<{
  submit: [payload: HealthMeasurementInput]
  cancel: []
}>()

const dateId = useId()
const weightId = useId()
const heightId = useId()
const systolicId = useId()
const diastolicId = useId()
const temperatureId = useId()
const notesId = useId()

const todayIso = getTodayIso()

function stringValue(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value).replace('.', ',')
}

const measuredOn = ref(props.initial?.measuredOn ?? todayIso)
const weight = ref(stringValue(props.initial?.weightKg))
const height = ref(stringValue(props.initial?.heightCm))
const systolic = ref(stringValue(props.initial?.systolic))
const diastolic = ref(stringValue(props.initial?.diastolic))
const temperature = ref(stringValue(props.initial?.temperatureC))
const notes = ref(props.initial?.notes ?? '')
const error = ref<string | null>(null)

function parseNumber(raw: string): number | null {
  const text = raw.trim().replace(',', '.')
  if (!text) return null
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : null
}

function onSubmit(): void {
  const numericFields: Array<[string, string]> = [
    ['Berat badan', weight.value],
    ['Tinggi badan', height.value],
    ['Tekanan sistolik', systolic.value],
    ['Tekanan diastolik', diastolic.value],
    ['Suhu tubuh', temperature.value]
  ]
  for (const [label, raw] of numericFields) {
    if (raw.trim() && parseNumber(raw) === null) {
      error.value = `${label} harus berupa angka.`
      return
    }
  }

  const payload: HealthMeasurementInput = {
    measuredOn: measuredOn.value,
    weightKg: parseNumber(weight.value),
    heightCm: parseNumber(height.value),
    systolic: parseNumber(systolic.value),
    diastolic: parseNumber(diastolic.value),
    temperatureC: parseNumber(temperature.value),
    notes: notes.value.trim() || null
  }

  const validation = validateMeasurementInput(payload, todayIso)
  if (validation) {
    error.value = validation
    return
  }
  error.value = null
  emit('submit', payload)
}
</script>

<template>
  <form class="health-form" @submit.prevent="onSubmit">
    <div class="health-form__head">
      <h3>{{ initial ? 'Ubah pengukuran' : 'Tambah pengukuran' }}</h3>
      <button type="button" class="icon-close" aria-label="Tutup formulir pengukuran" @click="emit('cancel')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>

    <div class="health-form__grid">
      <div class="health-field">
        <label class="health-label" :for="dateId">Tanggal pengukuran *</label>
        <input :id="dateId" v-model="measuredOn" type="date" class="health-input" :max="todayIso" required />
      </div>

      <div class="health-field">
        <label class="health-label" :for="weightId">Berat badan (kg)</label>
        <input :id="weightId" v-model="weight" type="text" inputmode="decimal" class="health-input" placeholder="Mis. 60,5" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="heightId">Tinggi badan (cm)</label>
        <input :id="heightId" v-model="height" type="text" inputmode="decimal" class="health-input" placeholder="Mis. 165" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="systolicId">Tekanan sistolik</label>
        <input :id="systolicId" v-model="systolic" type="text" inputmode="numeric" class="health-input" placeholder="Mis. 120" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="diastolicId">Tekanan diastolik</label>
        <input :id="diastolicId" v-model="diastolic" type="text" inputmode="numeric" class="health-input" placeholder="Mis. 80" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="temperatureId">Suhu tubuh (°C)</label>
        <input :id="temperatureId" v-model="temperature" type="text" inputmode="decimal" class="health-input" placeholder="Mis. 36,5" />
      </div>
    </div>

    <div class="health-field">
      <label class="health-label" :for="notesId">Catatan (opsional)</label>
      <textarea
        :id="notesId"
        v-model="notes"
        rows="2"
        class="health-input"
        placeholder="Mis. diukur pagi sebelum makan"
      ></textarea>
    </div>

    <p class="health-hint">Isi minimal satu angka pengukuran.</p>
    <p v-if="error" class="health-error" role="alert">{{ error }}</p>

    <div class="health-form__actions">
      <button type="button" class="btn-app btn-app--ghost" :disabled="saving" @click="emit('cancel')">
        Batal
      </button>
      <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
        <Check :size="18" aria-hidden="true" />
        <span>{{ saving ? 'Menyimpan...' : 'Simpan pengukuran' }}</span>
      </button>
    </div>
  </form>
</template>

<style scoped>
.health-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--tone-lavender);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.health-form__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
}

.health-form__head h3 {
  font-size: var(--text-lg);
}

.icon-close {
  display: inline-grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  color: var(--color-text-muted);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.health-form__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.health-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.health-label {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.health-input {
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

textarea.health-input {
  min-height: 4rem;
  resize: vertical;
}

.health-hint {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.health-error {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger);
}

.health-form__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

@media (min-width: 640px) {
  .health-form__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
