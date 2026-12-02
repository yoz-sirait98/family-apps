<script setup lang="ts">
import { ref, useId } from 'vue'
import { Check, X } from 'lucide-vue-next'
import { validateVisitInput } from '@/modules/health/services/healthService'
import type { HealthVisit, HealthVisitInput } from '@/modules/health/types/health'
import { getTodayIso } from '@/utils/date'

const props = withDefaults(
  defineProps<{
    initial?: HealthVisit | null
    saving?: boolean
  }>(),
  { initial: null, saving: false }
)

const emit = defineEmits<{
  submit: [payload: HealthVisitInput]
  cancel: []
}>()

const dateId = useId()
const placeId = useId()
const doctorId = useId()
const reasonId = useId()
const diagnosisId = useId()
const followUpId = useId()
const notesId = useId()

const todayIso = getTodayIso()
const visitedOn = ref(props.initial?.visitedOn ?? todayIso)
const place = ref(props.initial?.place ?? '')
const doctorName = ref(props.initial?.doctorName ?? '')
const reason = ref(props.initial?.reason ?? '')
const diagnosis = ref(props.initial?.diagnosis ?? '')
const followUpOn = ref(props.initial?.followUpOn ?? '')
const notes = ref(props.initial?.notes ?? '')
const error = ref<string | null>(null)

function onSubmit(): void {
  const payload: HealthVisitInput = {
    visitedOn: visitedOn.value,
    place: place.value.trim() || null,
    doctorName: doctorName.value.trim() || null,
    reason: reason.value.trim() || null,
    diagnosis: diagnosis.value.trim() || null,
    followUpOn: followUpOn.value || null,
    notes: notes.value.trim() || null
  }
  const validation = validateVisitInput(payload, todayIso)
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
      <h3>{{ initial ? 'Ubah catatan kunjungan' : 'Tambah catatan kunjungan' }}</h3>
      <button type="button" class="icon-close" aria-label="Tutup formulir kunjungan" @click="emit('cancel')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>

    <div class="health-form__grid">
      <div class="health-field">
        <label class="health-label" :for="dateId">Tanggal kunjungan *</label>
        <input :id="dateId" v-model="visitedOn" type="date" class="health-input" :max="todayIso" required />
      </div>

      <div class="health-field">
        <label class="health-label" :for="placeId">Tempat</label>
        <input :id="placeId" v-model="place" type="text" class="health-input" placeholder="Mis. Puskesmas, RS" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="doctorId">Dokter</label>
        <input :id="doctorId" v-model="doctorName" type="text" class="health-input" placeholder="Mis. dr. Sari" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="reasonId">Keluhan / alasan</label>
        <input :id="reasonId" v-model="reason" type="text" class="health-input" placeholder="Mis. demam tiga hari" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="diagnosisId">Hasil / diagnosis</label>
        <input :id="diagnosisId" v-model="diagnosis" type="text" class="health-input" placeholder="Mis. infeksi virus" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="followUpId">Kontrol lanjutan</label>
        <input :id="followUpId" v-model="followUpOn" type="date" class="health-input" />
      </div>
    </div>

    <div class="health-field">
      <label class="health-label" :for="notesId">Catatan (opsional)</label>
      <textarea
        :id="notesId"
        v-model="notes"
        rows="2"
        class="health-input"
        placeholder="Mis. obat diminum sampai habis, kontrol 1 minggu"
      ></textarea>
    </div>

    <p v-if="error" class="health-error" role="alert">{{ error }}</p>

    <div class="health-form__actions">
      <button type="button" class="btn-app btn-app--ghost" :disabled="saving" @click="emit('cancel')">
        Batal
      </button>
      <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
        <Check :size="18" aria-hidden="true" />
        <span>{{ saving ? 'Menyimpan...' : 'Simpan kunjungan' }}</span>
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
