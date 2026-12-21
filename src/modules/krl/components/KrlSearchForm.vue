<script setup lang="ts">
import { reactive, ref, useId } from 'vue'
import { ArrowLeftRight, Search } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import {
  getLocalSeconds,
  parseTimeInput,
  resolveStation,
  secondsToTimeInput,
  stationOptionLabel,
  type KrlTimetableIndex
} from '@/modules/krl/services/krlService'
import { parseIsoDate } from '@/utils/date'
import type { KrlSearchFormInitial, KrlSearchSelection } from '@/modules/krl/types/krl'

const props = withDefaults(
  defineProps<{
    index: KrlTimetableIndex
    todayIso: string
    initial?: KrlSearchFormInitial
    submitLabel?: string
  }>(),
  { initial: () => ({}), submitLabel: 'Cari jadwal' }
)

const emit = defineEmits<{ submit: [payload: KrlSearchSelection] }>()

const stationListId = useId()

function defaultTimeText(): string {
  return secondsToTimeInput(getLocalSeconds())
}

const originQuery = ref(props.initial?.originQuery ?? '')
const destinationQuery = ref(props.initial?.destinationQuery ?? '')
const dateIso = ref(props.initial?.dateIso ?? props.todayIso)
const timeText = ref(props.initial?.timeText ?? defaultTimeText())

const errors = reactive<{
  origin?: string
  destination?: string
  date?: string
  time?: string
}>({})

function clearError(field: keyof typeof errors): void {
  if (errors[field]) delete errors[field]
}

function swapStations(): void {
  const previousOrigin = originQuery.value
  originQuery.value = destinationQuery.value
  destinationQuery.value = previousOrigin
  clearError('origin')
  clearError('destination')
}

function handleSubmit(): void {
  errors.origin = undefined
  errors.destination = undefined
  errors.date = undefined
  errors.time = undefined

  const origin = resolveStation(props.index, originQuery.value)
  if (!origin) {
    errors.origin = originQuery.value.trim()
      ? 'Stasiun asal tidak dikenali. Pilih dari daftar atau tulis kode stasiun, mis. MRI.'
      : 'Stasiun asal wajib diisi.'
  }

  const destination = resolveStation(props.index, destinationQuery.value)
  if (!destination) {
    errors.destination = destinationQuery.value.trim()
      ? 'Stasiun tujuan tidak dikenali. Pilih dari daftar atau tulis kode stasiun, mis. BOO.'
      : 'Stasiun tujuan wajib diisi.'
  } else if (origin && destination.id === origin.id) {
    errors.destination = 'Stasiun tujuan harus berbeda dari stasiun asal.'
  }

  if (!dateIso.value || parseIsoDate(dateIso.value) === null) {
    errors.date = 'Pilih tanggal keberangkatan.'
  } else if (dateIso.value < props.todayIso) {
    errors.date = 'Tanggal tidak boleh sebelum hari ini.'
  }

  const afterSec = parseTimeInput(timeText.value)
  if (afterSec === null) {
    errors.time = 'Tulis jam dengan format JJ:MM, mis. 07:30.'
  }

  if (errors.origin || errors.destination || errors.date || errors.time) return
  if (!origin || !destination || afterSec === null) return

  emit('submit', {
    originStationId: origin.id,
    destinationStationId: destination.id,
    dateIso: dateIso.value,
    afterSec
  })
}
</script>

<template>
  <form class="krl-form card-surface" novalidate @submit.prevent="handleSubmit">
    <div class="krl-form__head">
      <h2>Cari jadwal</h2>
      <p>Jadwal hari kerja Commuter Line. Tulis nama atau kode stasiun.</p>
    </div>

    <datalist :id="stationListId">
      <option v-for="station in index.stationsSorted" :key="station.id" :value="stationOptionLabel(station)" />
    </datalist>

    <FormField
      v-slot="{ id, describedBy, invalid }"
      label="Stasiun asal"
      :error="errors.origin"
      hint="Bisa juga ketik kode stasiun, mis. MRI."
      required
    >
      <input
        :id="id"
        v-model="originQuery"
        class="field-input"
        type="text"
        :list="stationListId"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        placeholder="Mis. Manggarai (MRI)"
        aria-required="true"
        :aria-invalid="invalid ? 'true' : undefined"
        :aria-describedby="describedBy"
        @input="clearError('origin')"
      />
    </FormField>

    <div class="krl-form__swap">
      <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="swapStations">
        <ArrowLeftRight :size="16" aria-hidden="true" />
        <span>Tukar arah</span>
      </button>
    </div>

    <FormField
      v-slot="{ id, describedBy, invalid }"
      label="Stasiun tujuan"
      :error="errors.destination"
      hint="Bisa juga ketik kode stasiun, mis. BOO."
      required
    >
      <input
        :id="id"
        v-model="destinationQuery"
        class="field-input"
        type="text"
        :list="stationListId"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        placeholder="Mis. Bogor (BOO)"
        aria-required="true"
        :aria-invalid="invalid ? 'true' : undefined"
        :aria-describedby="describedBy"
        @input="clearError('destination')"
      />
    </FormField>

    <div class="krl-form__when">
      <FormField
        v-slot="{ id, describedBy, invalid }"
        label="Tanggal berangkat"
        :error="errors.date"
        required
      >
        <input
          :id="id"
          v-model="dateIso"
          class="field-input"
          type="date"
          aria-required="true"
          :aria-invalid="invalid ? 'true' : undefined"
          :aria-describedby="describedBy"
          @input="clearError('date')"
        />
      </FormField>

      <FormField
        v-slot="{ id, describedBy, invalid }"
        label="Berangkat mulai"
        :error="errors.time"
        required
      >
        <input
          :id="id"
          v-model="timeText"
          class="field-input"
          type="time"
          aria-required="true"
          :aria-invalid="invalid ? 'true' : undefined"
          :aria-describedby="describedBy"
          @input="clearError('time')"
        />
      </FormField>
    </div>

    <div class="krl-form__actions">
      <button type="submit" class="btn-app btn-app--primary">
        <Search :size="18" aria-hidden="true" />
        <span>{{ submitLabel }}</span>
      </button>
    </div>
  </form>
</template>

<style scoped>
.krl-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
  max-width: 48rem;
}

.krl-form__head h2 {
  font-size: var(--text-xl);
  letter-spacing: -0.02em;
}

.krl-form__head p {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.krl-form__swap {
  display: flex;
}

.krl-form__when {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-3);
}

.krl-form__actions {
  display: flex;
  margin-top: var(--space-1);
}

.krl-form__actions .btn-app {
  width: 100%;
}

@media (min-width: 480px) {
  .krl-form__when {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (min-width: 720px) {
  .krl-form__actions {
    justify-content: flex-end;
  }

  .krl-form__actions .btn-app {
    width: auto;
    padding-inline: var(--space-6);
  }
}
</style>
