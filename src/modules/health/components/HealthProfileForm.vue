<script setup lang="ts">
import { ref, useId } from 'vue'
import { Check, X } from 'lucide-vue-next'
import { BLOOD_TYPES, type BloodType, type HealthProfile, type HealthProfileInput } from '@/modules/health/types/health'

const props = withDefaults(
  defineProps<{
    initial?: HealthProfile | null
    saving?: boolean
  }>(),
  { initial: null, saving: false }
)

const emit = defineEmits<{
  submit: [payload: HealthProfileInput]
  cancel: []
}>()

const bloodId = useId()
const allergiesId = useId()
const conditionsId = useId()
const notesId = useId()

const bloodType = ref<BloodType>(props.initial?.bloodType ?? 'unknown')
const allergies = ref(props.initial?.allergies ?? '')
const conditions = ref(props.initial?.conditions ?? '')
const notes = ref(props.initial?.notes ?? '')

function onSubmit(): void {
  emit('submit', {
    bloodType: bloodType.value,
    allergies: allergies.value.trim() || null,
    conditions: conditions.value.trim() || null,
    notes: notes.value.trim() || null
  })
}
</script>

<template>
  <form class="health-form" @submit.prevent="onSubmit">
    <div class="health-form__head">
      <h3>Profil kesehatan anggota</h3>
      <button type="button" class="icon-close" aria-label="Tutup formulir profil kesehatan" @click="emit('cancel')">
        <X :size="18" aria-hidden="true" />
      </button>
    </div>

    <div class="health-form__grid">
      <div class="health-field">
        <label class="health-label" :for="bloodId">Golongan darah</label>
        <select :id="bloodId" v-model="bloodType" class="health-input">
          <option v-for="option in BLOOD_TYPES" :key="option.value" :value="option.value">
            {{ option.label }}
          </option>
        </select>
      </div>

      <div class="health-field">
        <label class="health-label" :for="allergiesId">Alergi</label>
        <input
          :id="allergiesId"
          v-model="allergies"
          type="text"
          class="health-input"
          placeholder="Mis. udang, debu, penisilin"
        />
      </div>

      <div class="health-field">
        <label class="health-label" :for="conditionsId">Kondisi / riwayat</label>
        <input
          :id="conditionsId"
          v-model="conditions"
          type="text"
          class="health-input"
          placeholder="Mis. asma, hipertensi"
        />
      </div>
    </div>

    <div class="health-field">
      <label class="health-label" :for="notesId">Catatan lain (opsional)</label>
      <textarea
        :id="notesId"
        v-model="notes"
        rows="2"
        class="health-input"
        placeholder="Mis. obat rutin, pantangan makanan"
      ></textarea>
    </div>

    <div class="health-form__actions">
      <button type="button" class="btn-app btn-app--ghost" :disabled="saving" @click="emit('cancel')">
        Batal
      </button>
      <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
        <Check :size="18" aria-hidden="true" />
        <span>{{ saving ? 'Menyimpan...' : 'Simpan profil' }}</span>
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
