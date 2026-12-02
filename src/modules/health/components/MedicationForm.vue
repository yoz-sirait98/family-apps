<script setup lang="ts">
import { ref, useId } from 'vue'
import { Check, X } from 'lucide-vue-next'
import { validateMedicationInput } from '@/modules/health/services/healthService'
import type { HealthMedication, HealthMedicationInput } from '@/modules/health/types/health'

const props = withDefaults(
  defineProps<{
    initial?: HealthMedication | null
    saving?: boolean
  }>(),
  { initial: null, saving: false }
)

const emit = defineEmits<{
  submit: [payload: HealthMedicationInput]
  cancel: []
}>()

const nameId = useId()
const doseId = useId()
const frequencyId = useId()
const purposeId = useId()
const startedId = useId()
const endedId = useId()
const notesId = useId()

const name = ref(props.initial?.name ?? '')
const dose = ref(props.initial?.dose ?? '')
const frequency = ref(props.initial?.frequency ?? '')
const purpose = ref(props.initial?.purpose ?? '')
const startedOn = ref(props.initial?.startedOn ?? '')
const endedOn = ref(props.initial?.endedOn ?? '')
const isActive = ref(props.initial?.isActive ?? true)
const notes = ref(props.initial?.notes ?? '')
const error = ref<string | null>(null)

function onSubmit(): void {
  const payload: HealthMedicationInput = {
    name: name.value.trim(),
    dose: dose.value.trim() || null,
    frequency: frequency.value.trim() || null,
    purpose: purpose.value.trim() || null,
    startedOn: startedOn.value || null,
    endedOn: endedOn.value || null,
    isActive: isActive.value,
    notes: notes.value.trim() || null
  }
  const validation = validateMedicationInput(payload)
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
      <h3>{{ initial ? 'Ubah catatan obat' : 'Tambah catatan obat' }}</h3>
      <button type="button" class="icon-close" aria-label="Tutup formulir obat" @click="emit('cancel')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>

    <div class="health-form__grid">
      <div class="health-field">
        <label class="health-label" :for="nameId">Nama obat *</label>
        <input
          :id="nameId"
          v-model="name"
          type="text"
          class="health-input"
          placeholder="Mis. Paracetamol, Amoxicillin"
          required
        />
      </div>

      <div class="health-field">
        <label class="health-label" :for="doseId">Dosis</label>
        <input :id="doseId" v-model="dose" type="text" class="health-input" placeholder="Mis. 500 mg" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="frequencyId">Frekuensi</label>
        <input
          :id="frequencyId"
          v-model="frequency"
          type="text"
          class="health-input"
          placeholder="Mis. 2x sehari sesudah makan"
        />
      </div>

      <div class="health-field">
        <label class="health-label" :for="purposeId">Untuk keluhan</label>
        <input
          :id="purposeId"
          v-model="purpose"
          type="text"
          class="health-input"
          placeholder="Mis. demam, batuk"
        />
      </div>

      <div class="health-field">
        <label class="health-label" :for="startedId">Tanggal mulai</label>
        <input :id="startedId" v-model="startedOn" type="date" class="health-input" />
      </div>

      <div class="health-field">
        <label class="health-label" :for="endedId">Tanggal selesai</label>
        <input :id="endedId" v-model="endedOn" type="date" class="health-input" />
      </div>
    </div>

    <label class="health-check">
      <input v-model="isActive" type="checkbox" />
      <span>Masih diminum</span>
    </label>

    <div class="health-field">
      <label class="health-label" :for="notesId">Catatan (opsional)</label>
      <textarea
        :id="notesId"
        v-model="notes"
        rows="2"
        class="health-input"
        placeholder="Mis. diminum setelah makan, sisa 3 hari"
      ></textarea>
    </div>

    <p v-if="error" class="health-error" role="alert">{{ error }}</p>

    <div class="health-form__actions">
      <button type="button" class="btn-app btn-app--ghost" :disabled="saving" @click="emit('cancel')">
        Batal
      </button>
      <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
        <Check :size="18" aria-hidden="true" />
        <span>{{ saving ? 'Menyimpan...' : 'Simpan obat' }}</span>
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

.health-check {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-heading);
}

.health-check input {
  width: 1.15rem;
  height: 1.15rem;
  accent-color: var(--color-primary);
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
