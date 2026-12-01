<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Info, Save, Users } from 'lucide-vue-next'
import CycleMemberPicker from '@/modules/cycle/components/CycleMemberPicker.vue'
import CycleSubNav from '@/modules/cycle/components/CycleSubNav.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useCycleStore } from '@/modules/cycle/stores/cycle'
import {
  CYCLE_LENGTH_MAX_DAYS,
  CYCLE_LENGTH_MIN_DAYS,
  PERIOD_LENGTH_MAX_DAYS,
  PERIOD_LENGTH_MIN_DAYS
} from '@/modules/cycle/types/cycle'

const householdStore = useHouseholdStore()
const cycleStore = useCycleStore()
const toast = useToast()

const cycleLength = ref('')
const periodLength = ref('')
const notes = ref('')
const formError = ref<string | null>(null)
const saving = ref(false)

const averageNote = computed(() => {
  const stats = cycleStore.prediction.stats
  if (stats.loggedCycleCount === 0) return null
  return `Dari catatan saat ini: rata-rata ${stats.averageCycleLength} hari per siklus dan ${stats.averagePeriodLength} hari haid.`
})

onMounted(() => {
  void cycleStore.ensureLoaded()
})

watch(
  () => cycleStore.profile?.id,
  () => {
    cycleLength.value = String(cycleStore.settings.cycleLengthDays)
    periodLength.value = String(cycleStore.settings.periodLengthDays)
    notes.value = cycleStore.profile?.notes ?? ''
    formError.value = null
  },
  { immediate: true }
)

function retryLoad(): void {
  const target = cycleStore.memberId
  if (target) void cycleStore.loadForMember(target)
}

async function handleMemberChange(memberId: string): Promise<void> {
  try {
    await cycleStore.setMember(memberId)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal memuat data anggota tersebut.')
  }
}

async function saveSettings(): Promise<void> {
  const parsedCycle = Number(cycleLength.value)
  const parsedPeriod = Number(periodLength.value)

  if (!Number.isInteger(parsedCycle) || parsedCycle < CYCLE_LENGTH_MIN_DAYS || parsedCycle > CYCLE_LENGTH_MAX_DAYS) {
    formError.value = `Panjang siklus harus bilangan bulat antara ${CYCLE_LENGTH_MIN_DAYS} dan ${CYCLE_LENGTH_MAX_DAYS} hari.`
    return
  }
  if (!Number.isInteger(parsedPeriod) || parsedPeriod < PERIOD_LENGTH_MIN_DAYS || parsedPeriod > PERIOD_LENGTH_MAX_DAYS) {
    formError.value = `Durasi haid harus bilangan bulat antara ${PERIOD_LENGTH_MIN_DAYS} dan ${PERIOD_LENGTH_MAX_DAYS} hari.`
    return
  }

  formError.value = null
  saving.value = true
  try {
    await cycleStore.saveProfile({
      cycleLengthDays: parsedCycle,
      periodLengthDays: parsedPeriod,
      notes: notes.value.trim() || null
    })
    toast.success('Pengaturan siklus disimpan.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan siklus.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="cycle-page">
    <CycleSubNav />

    <header class="cycle-hero">
      <div>
        <h1>Pengaturan Siklus</h1>
        <p>Atur perkiraan awal dan pilih anggota keluarga yang siklusnya dicatat.</p>
      </div>

      <CycleMemberPicker
        :members="householdStore.activeMembers"
        :model-value="cycleStore.memberId"
        @update:model-value="handleMemberChange"
      />
    </header>

    <LoadingState v-if="cycleStore.loading && !cycleStore.loaded" message="Memuat pengaturan siklus..." />

    <ErrorState
      v-else-if="cycleStore.error"
      title="Pengaturan belum bisa dimuat"
      :message="cycleStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <EmptyState
      v-else-if="householdStore.activeMembers.length === 0"
      title="Belum ada anggota keluarga"
      message="Tambahkan profil anggota keluarga di Pengaturan agar pengaturan siklus bisa disimpan untuk orang yang tepat."
      :icon="Users"
    >
      <RouterLink to="/settings" class="btn-app btn-app--primary">Buka Pengaturan Keluarga</RouterLink>
    </EmptyState>

    <form v-else-if="cycleStore.loaded" class="settings-form" @submit.prevent="saveSettings">
      <div class="settings-intro">
        <h2>Perkiraan awal</h2>
        <p>
          Nilai ini dipakai saat riwayat belum cukup untuk menghitung rata-rata. Setelah ada beberapa catatan,
          aplikasi memakai rata-rata siklus Anda sendiri.
        </p>
        <p v-if="!cycleStore.hasProfile" class="settings-status">
          Belum ada pengaturan tersimpan. Nilai bawaan yang dipakai saat ini: 28 hari siklus dan 5 hari haid.
        </p>
        <p v-else-if="averageNote" class="settings-status">{{ averageNote }}</p>
      </div>

      <div class="settings-grid">
        <div class="settings-field">
          <label class="settings-label" for="cycle-length">Panjang siklus (hari)</label>
          <input
            id="cycle-length"
            v-model="cycleLength"
            type="number"
            class="settings-input"
            :min="CYCLE_LENGTH_MIN_DAYS"
            :max="CYCLE_LENGTH_MAX_DAYS"
            step="1"
            inputmode="numeric"
            required
          />
          <p class="settings-hint">
            Jarak dari hari pertama haid ke hari pertama haid berikutnya ({{ CYCLE_LENGTH_MIN_DAYS }}-{{
              CYCLE_LENGTH_MAX_DAYS
            }}
            hari).
          </p>
        </div>

        <div class="settings-field">
          <label class="settings-label" for="period-length">Durasi haid (hari)</label>
          <input
            id="period-length"
            v-model="periodLength"
            type="number"
            class="settings-input"
            :min="PERIOD_LENGTH_MIN_DAYS"
            :max="PERIOD_LENGTH_MAX_DAYS"
            step="1"
            inputmode="numeric"
            required
          />
          <p class="settings-hint">
            Perkiraan lama haid berlangsung ({{ PERIOD_LENGTH_MIN_DAYS }}-{{ PERIOD_LENGTH_MAX_DAYS }} hari).
          </p>
        </div>
      </div>

      <div class="settings-field">
        <label class="settings-label" for="cycle-notes">Catatan (opsional)</label>
        <textarea
          id="cycle-notes"
          v-model="notes"
          rows="2"
          class="settings-input"
          placeholder="Mis. siklus sering bergeser saat stres"
        ></textarea>
      </div>

      <p v-if="formError" class="settings-error" role="alert">{{ formError }}</p>

      <div class="settings-actions">
        <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
          <Save :size="18" aria-hidden="true" />
          <span>{{ saving ? 'Menyimpan...' : 'Simpan pengaturan' }}</span>
        </button>
      </div>

      <aside class="settings-note" aria-label="Privasi dan batasan perkiraan">
        <span class="settings-note__icon" aria-hidden="true"><Info :size="18" aria-hidden="true" /></span>
        <div>
          <p>
            Data siklus tersimpan per keluarga dan dilindungi aturan akses database, sehingga hanya akun pemilik
            keluarga yang bisa membukanya.
          </p>
          <p>
            Perkiraan bersifat informatif dan bukan pengganti saran medis. Jika siklus sangat tidak teratur atau ada
            keluhan yang mengganggu, konsultasikan dengan tenaga kesehatan.
          </p>
        </div>
      </aside>
    </form>
  </div>
</template>

<style scoped>
.cycle-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.cycle-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-3);
}

.cycle-hero h1 {
  font-size: var(--text-2xl);
}

.cycle-hero p {
  max-width: 34rem;
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.settings-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.settings-intro h2 {
  font-size: var(--text-lg);
}

.settings-intro p {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.settings-status {
  padding: var(--space-2) var(--space-3);
  background: var(--tone-rose);
  border-radius: var(--radius-md);
}

.settings-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.settings-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
}

.settings-label {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.settings-input {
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

textarea.settings-input {
  min-height: 4rem;
  resize: vertical;
}

.settings-hint {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.settings-error {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger);
}

.settings-actions {
  display: flex;
  justify-content: flex-end;
}

.settings-note {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-3);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
  border-radius: var(--radius-md);
}

.settings-note p + p {
  margin-top: var(--space-2);
}

.settings-note__icon {
  flex: none;
  margin-top: 1px;
  color: var(--color-primary-strong);
}

@media (min-width: 640px) {
  .settings-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
