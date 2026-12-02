<script setup lang="ts">
import { ref, useId } from 'vue'
import { Check, X } from 'lucide-vue-next'
import { validateVaccinationInput } from '@/modules/health/services/healthService'
import type {
  HealthVaccination,
  HealthVaccinationInput
} from '@/modules/health/types/health'
import { getTodayIso } from '@/utils/date'

const props = withDefaults(
  defineProps<{
    initial?: HealthVaccination | null
    saving?: boolean
  }>(),
  { initial: null, saving: false }
)

const emit = defineEmits<{
  submit: [payload: HealthVaccinationInput]
  cancel: []
}>()

const nameId = useId()
const doseId = useId()
const administeredId = useId()
const nextDueId = useId()
const placeId = useId()
const notesId = useId()

const todayIso = getTodayIso()
const vaccineName = ref(props.initial?.vaccineName ?? '')
const doseLabel = ref(props.initial?.doseLabel ?? '')
const administeredOn = ref(props.initial?.administeredOn ?? '')
const nextDueOn = ref(props.initial?.nextDueOn ?? '')
const place = ref(props.initial?.place ?? '')
const notes = ref(props.initial?.notes ?? '')
const error = ref<string | null>(null)

function onSubmit(): void {
  const payload: HealthVaccinationInput = {
    vaccineName: vaccineName.value.trim(),
    doseLabel: doseLabel.value.trim() || null,
    administeredOn: administeredOn.value || null,
    nextDueOn: nextDueOn.value || null,
    place: place.value.trim() || null,
    notes: notes.value.trim() || null
  }
  const validation = validateVaccinationInput(payload, todayIso)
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
      <h3>{{ initial ? 'Ubah catatan imunisasi' : 'Tambah catatan imunisasi' }}</h3>
      <button type="button" class="icon-close" aria-label="Tutup formulir imunisasi" @click="emit('cancel')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>

    <div class="health-form__grid">
      <div class="health-field">
        <label class="health-label" :for="nameId">Nama vaksin *</label>
        <input
          :id="nameId"
          v-model="vaccineName"
          type="text"
          class="health-input"
          placeholder="Mis. Campak, Influenza, HPV"
          required
        />
      </div>

      <div class="health-field">
        <label class="health-label" :for="doseId">Dosis</label>
        <input
          :id="doseId"
          v-model="doseLabel"
          type="text"
          class="health-input"
          placeholder="Mis. Dosis 1, Booster"
        />
      </div>

      <div class="health-field">
        <label class="health-label" :for="administeredId">Tanggal diberikan</label>
        <input
          :id="administeredId"
          v-model="administeredOn"
          type="date"
          class="health-input"
          :max="todayIso"
        />
      </div>

      <div class="health-field">
        <label class="health-label" :for="nextDueId">Jadwal berikutnya</label>
        <input :id="nextDueId" v-model="nextDueOn" type="date" class="health-input" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="placeId">Tempat</label>
        <input
          :id="placeId"
          v-model="place"
          type="text"
          class="health-input"
          placeholder="Mis. Puskesmas, Klinik Sehat"
        />
      </div>
    </div>

    <div class="health-field">
      <label class="health-label" :for="notesId">Catatan (opsional)</label>
      <textarea
        :id="notesId"
        v-model="notes"
        rows="2"
        class="health-input"
        placeholder="Mis. reaksi ringan setelah suntik"
      ></textarea>
    </div>

    <p class="health-hint">Isi minimal tanggal pemberian atau tanggal jadwal berikutnya.</p>
    <p v-if="error" class="health-error" role="alert">{{ error }}</p>

    <div class="health-form__actions">
      <button type="button" class="btn-app btn-app--ghost" :disabled="saving" @click="emit('cancel')">
        Batal
      </button>
      <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
        <Check :size="18" aria-hidden="true" />
        <span>{{ saving ? 'Menyimpan...' : 'Simpan imunisasi' }}</span>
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
