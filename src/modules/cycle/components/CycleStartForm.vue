<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { CalendarPlus } from 'lucide-vue-next'
import { addDays, formatFullDate, getTodayIso, isValidIsoDate } from '@/modules/cycle/services/cycleService'

const props = withDefaults(
  defineProps<{
    saving?: boolean
    title?: string
    message?: string
  }>(),
  {
    saving: false,
    title: 'Mulai dari hari pertama haid terakhir',
    message: 'Catat tanggal mulai haid. Setelah ada dua catatan, perkiraan siklus berikutnya muncul otomatis.'
  }
)

const emit = defineEmits<{ submit: [dateIso: string] }>()

const dateId = useId()
const todayIso = getTodayIso()
const date = ref(todayIso)
const error = ref<string | null>(null)

const maxDate = computed(() => todayIso)
const minDate = computed(() => addDays(todayIso, -730))
const selectedLabel = computed(() => (isValidIsoDate(date.value) ? formatFullDate(date.value) : ''))

function onSubmit(): void {
  if (!isValidIsoDate(date.value)) {
    error.value = 'Pilih tanggal yang valid.'
    return
  }
  if (date.value > todayIso) {
    error.value = 'Hari pertama haid tidak boleh di tanggal mendatang.'
    return
  }
  error.value = null
  emit('submit', date.value)
}
</script>

<template>
  <section class="start-card">
    <div class="start-card__body">
      <h2>{{ props.title }}</h2>
      <p>{{ props.message }}</p>

      <form class="start-form" @submit.prevent="onSubmit">
        <div class="start-row">
          <div class="start-field">
            <label class="start-label" :for="dateId">Tanggal mulai haid</label>
            <input
              :id="dateId"
              v-model="date"
              type="date"
              class="start-input"
              :max="maxDate"
              :min="minDate"
              :aria-invalid="error ? 'true' : undefined"
              :aria-describedby="error ? `${dateId}-error` : undefined"
              required
            />
          </div>

          <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
            <CalendarPlus :size="18" aria-hidden="true" />
            <span>{{ saving ? 'Menyimpan...' : 'Simpan hari pertama haid' }}</span>
          </button>
        </div>

        <p v-if="selectedLabel" class="start-selected">{{ selectedLabel }}</p>
        <p v-if="error" :id="`${dateId}-error`" class="start-error" role="alert">{{ error }}</p>
      </form>
    </div>
  </section>
</template>

<style scoped>
.start-card {
  padding: var(--space-5);
  background: var(--tone-rose);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.start-card__body h2 {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.start-card__body p {
  max-width: 38rem;
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.start-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin-top: var(--space-4);
}

/* Baris ini menyelaraskan tombol dengan tepi bawah input tanggal, bukan
   dengan teks bantuan di bawahnya, agar tombol tidak turun sendiri. */
.start-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: var(--space-3);
}

.start-field {
  display: flex;
  flex: 1 1 14rem;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.start-label {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.start-input {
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

.start-input[aria-invalid='true'] {
  border-color: var(--color-danger);
  border-width: 2px;
}

.start-selected {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.start-error {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-danger);
}

/* Di ponsel sempit tombol turun ke baris berikutnya dan mengisi lebar penuh
   agar target sentuh tetap nyaman. */
@media (max-width: 479px) {
  .start-row .btn-app {
    flex: 1 1 100%;
  }
}
</style>
