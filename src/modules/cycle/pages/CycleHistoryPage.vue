<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { History, Pencil, Trash2 } from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import CycleLengthChart from '@/modules/cycle/components/CycleLengthChart.vue'
import CycleSubNav from '@/modules/cycle/components/CycleSubNav.vue'
import { useToast } from '@/composables/useToast'
import { useCycleStore } from '@/modules/cycle/stores/cycle'
import {
  describeCycleLengthDelta,
  diffDays,
  formatDateRange,
  getPeriodDurationDays,
  getSymptomFrequency,
  getTodayIso
} from '@/modules/cycle/services/cycleService'
import type { CyclePeriod } from '@/modules/cycle/types/cycle'

const cycleStore = useCycleStore()
const toast = useToast()

const todayIso = getTodayIso()

const editingId = ref<string | null>(null)
const editStart = ref('')
const editEnd = ref('')
const editNotes = ref('')
const editError = ref<string | null>(null)
const editSaving = ref(false)

const deleteTarget = ref<CyclePeriod | null>(null)
const deleting = ref(false)

const periodsAscending = computed(() =>
  [...cycleStore.periods].sort((a, b) => a.startedOn.localeCompare(b.startedOn))
)

const symptomFrequency = computed(() => getSymptomFrequency(cycleStore.dayLogs).slice(0, 6))
const maxSymptomCount = computed(() =>
  symptomFrequency.value.reduce((max, item) => Math.max(max, item.count), 0)
)

onMounted(() => {
  void cycleStore.ensureLoaded()
})

function retryLoad(): void {
  const target = cycleStore.memberId
  if (target) void cycleStore.loadForMember(target)
}

function cycleLengthFor(periodId: string): number | null {
  const list = periodsAscending.value
  const index = list.findIndex((period) => period.id === periodId)
  if (index <= 0) return null
  const length = diffDays(list[index - 1]!.startedOn, list[index]!.startedOn)
  return length > 0 ? length : null
}

function previousCycleLengthFor(periodId: string): number | null {
  const list = periodsAscending.value
  const index = list.findIndex((period) => period.id === periodId)
  if (index < 2) return null
  const length = diffDays(list[index - 2]!.startedOn, list[index - 1]!.startedOn)
  return length > 0 ? length : null
}

function deltaFor(periodId: string): string | null {
  return describeCycleLengthDelta(cycleLengthFor(periodId), previousCycleLengthFor(periodId))
}

function beginEdit(period: CyclePeriod): void {
  editingId.value = period.id
  editStart.value = period.startedOn
  editEnd.value = period.endedOn ?? ''
  editNotes.value = period.notes ?? ''
  editError.value = null
}

function cancelEdit(): void {
  editingId.value = null
  editError.value = null
}

async function saveEdit(): Promise<void> {
  const periodId = editingId.value
  if (!periodId) return

  if (!editStart.value) {
    editError.value = 'Tanggal mulai wajib diisi.'
    return
  }
  if (editStart.value > todayIso) {
    editError.value = 'Tanggal mulai tidak boleh di masa mendatang.'
    return
  }
  if (editEnd.value) {
    if (editEnd.value > todayIso) {
      editError.value = 'Tanggal selesai tidak boleh di masa mendatang.'
      return
    }
    if (editEnd.value < editStart.value) {
      editError.value = 'Tanggal selesai tidak boleh sebelum tanggal mulai.'
      return
    }
  }

  editSaving.value = true
  try {
    await cycleStore.updatePeriod(periodId, {
      startedOn: editStart.value,
      endedOn: editEnd.value || null,
      notes: editNotes.value.trim() || null
    })
    toast.success('Catatan haid diperbarui.')
    editingId.value = null
    editError.value = null
  } catch (err) {
    editError.value = err instanceof Error ? err.message : 'Gagal memperbarui catatan haid.'
  } finally {
    editSaving.value = false
  }
}

function requestDelete(period: CyclePeriod): void {
  deleteTarget.value = period
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value
  if (!target) return
  deleting.value = true
  try {
    await cycleStore.deletePeriod(target.id)
    toast.success('Catatan haid dihapus.')
    deleteTarget.value = null
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus catatan haid.')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="cycle-page">
    <CycleSubNav />

    <header class="cycle-hero">
      <div>
        <h1>Riwayat Siklus</h1>
        <p>
          Semua catatan haid dan pola panjang siklus.
          <template v-if="cycleStore.memberName">Untuk {{ cycleStore.memberName }}.</template>
        </p>
      </div>
    </header>

    <LoadingState v-if="cycleStore.loading && !cycleStore.loaded" message="Memuat riwayat siklus..." />

    <ErrorState
      v-else-if="cycleStore.error"
      title="Riwayat belum bisa dimuat"
      :message="cycleStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <EmptyState
      v-else-if="cycleStore.loaded && cycleStore.periods.length === 0"
      title="Belum ada riwayat haid"
      message="Riwayat muncul setelah Anda mencatat hari pertama haid. Mulai dari Ringkasan atau Kalender."
      :icon="History"
    >
      <RouterLink :to="{ name: 'cycle' }" class="btn-app btn-app--primary">Buka Ringkasan Siklus</RouterLink>
    </EmptyState>

    <template v-else-if="cycleStore.loaded">
      <section class="history-section" aria-labelledby="cycle-periods-title">
        <h2 id="cycle-periods-title" class="section-title">Catatan haid</h2>

        <ul class="period-list">
          <li v-for="period in cycleStore.periodsNewestFirst" :key="period.id" class="period-card">
            <div class="period-main">
              <div class="period-head">
                <strong class="period-range">
                  {{ formatDateRange(period.startedOn, period.endedOn ?? period.startedOn) }}
                </strong>
                <span
                  class="status-pill"
                  :class="period.endedOn ? 'status-pill--success' : 'status-pill--muted'"
                >
                  {{ period.endedOn ? 'Selesai' : 'Belum ditutup' }}
                </span>
              </div>

              <p class="period-meta">
                Durasi haid:
                <strong>{{ getPeriodDurationDays(period) ?? 'belum lengkap' }}</strong>
                <template v-if="getPeriodDurationDays(period)"> hari</template>
                · Panjang siklus:
                <strong>{{ cycleLengthFor(period.id) ?? 'pertama tercatat' }}</strong>
                <template v-if="cycleLengthFor(period.id)"> hari</template>
              </p>

              <p v-if="deltaFor(period.id)" class="period-delta">{{ deltaFor(period.id) }}</p>
              <p v-if="period.notes" class="period-notes">{{ period.notes }}</p>

              <div class="period-actions">
                <button type="button" class="btn-app btn-app--ghost btn-app--sm" @click="beginEdit(period)">
                  <Pencil :size="16" aria-hidden="true" />
                  <span>Ubah<span class="sr-only"> catatan haid {{ formatDateRange(period.startedOn, period.endedOn ?? period.startedOn) }}</span></span>
                </button>
                <button type="button" class="btn-app btn-app--ghost btn-app--sm period-delete" @click="requestDelete(period)">
                  <Trash2 :size="16" aria-hidden="true" />
                  <span>Hapus<span class="sr-only"> catatan haid {{ formatDateRange(period.startedOn, period.endedOn ?? period.startedOn) }}</span></span>
                </button>
              </div>
            </div>

            <form v-if="editingId === period.id" class="edit-form" @submit.prevent="saveEdit">
              <h3 class="edit-title">Ubah catatan haid</h3>

              <div class="edit-grid">
                <div class="edit-field">
                  <label class="edit-label" for="edit-start">Tanggal mulai</label>
                  <input id="edit-start" v-model="editStart" type="date" class="edit-input" :max="todayIso" required />
                </div>
                <div class="edit-field">
                  <label class="edit-label" for="edit-end">Tanggal selesai (opsional)</label>
                  <input id="edit-end" v-model="editEnd" type="date" class="edit-input" :max="todayIso" />
                </div>
              </div>

              <div class="edit-field">
                <label class="edit-label" for="edit-notes">Catatan (opsional)</label>
                <textarea id="edit-notes" v-model="editNotes" rows="2" class="edit-input"></textarea>
              </div>

              <p v-if="editError" class="edit-error" role="alert">{{ editError }}</p>

              <div class="edit-actions">
                <button type="button" class="btn-app btn-app--ghost" :disabled="editSaving" @click="cancelEdit">
                  Batal
                </button>
                <button type="submit" class="btn-app btn-app--primary" :disabled="editSaving">
                  {{ editSaving ? 'Menyimpan...' : 'Simpan perubahan' }}
                </button>
              </div>
            </form>
          </li>
        </ul>
      </section>

      <CycleLengthChart
        :intervals="cycleStore.prediction.stats.intervals"
        :average="cycleStore.prediction.averageCycleLength"
      />

      <section class="symptom-section" aria-labelledby="cycle-symptoms-title">
        <h2 id="cycle-symptoms-title" class="section-title">Gejala yang paling sering</h2>

        <ul v-if="symptomFrequency.length > 0" class="freq-list">
          <li v-for="item in symptomFrequency" :key="item.symptom" class="freq-item">
            <div class="freq-head">
              <span class="freq-label">{{ item.label }}</span>
              <span class="freq-count">{{ item.count }} catatan</span>
            </div>
            <div class="freq-bar" aria-hidden="true">
              <div
                class="freq-bar__fill"
                :style="{ width: `${Math.max(6, Math.round((item.count / maxSymptomCount) * 100))}%` }"
              ></div>
            </div>
          </li>
        </ul>

        <p v-else class="empty-note">
          Belum ada gejala tercatat. Tambahkan lewat Kalender saat ada keluhan yang ingin diingat.
        </p>
      </section>
    </template>

    <ConfirmDialog
      :open="deleteTarget !== null"
      title="Hapus catatan haid?"
      message="Satu catatan haid akan dihapus permanen. Perkiraan siklus akan dihitung ulang dari catatan yang tersisa."
      confirm-label="Hapus catatan"
      cancel-label="Batal"
      danger
      :busy="deleting"
      @confirm="confirmDelete"
      @cancel="deleteTarget = null"
    />
  </div>
</template>

<style scoped>
.cycle-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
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

.section-title {
  font-size: var(--text-lg);
}

.period-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: var(--space-3) 0 0;
  padding: 0;
  list-style: none;
}

.period-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.period-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.period-range {
  font-family: var(--font-heading);
  font-size: var(--text-lg);
  color: var(--color-heading);
  letter-spacing: -0.01em;
}

.period-meta {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.period-meta strong {
  color: var(--color-heading);
}

.period-delta {
  margin-top: 2px;
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-primary-strong);
}

.period-notes {
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.period-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.period-delete {
  color: var(--color-danger-strong);
}

.edit-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}

.edit-title {
  font-size: var(--text-base);
}

.edit-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-2);
}

.edit-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.edit-label {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.edit-input {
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

textarea.edit-input {
  min-height: 4rem;
  resize: vertical;
}

.edit-error {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger);
}

.edit-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

.freq-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: var(--space-3) 0 0;
  padding: 0;
  list-style: none;
}

.freq-item {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.freq-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}

.freq-label {
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-heading);
}

.freq-count {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.freq-bar {
  height: 0.5rem;
  background: var(--color-surface-muted);
  border-radius: var(--radius-pill);
  overflow: hidden;
}

.freq-bar__fill {
  height: 100%;
  background: var(--color-cycle);
  border-radius: var(--radius-pill);
}

.empty-note {
  margin-top: var(--space-3);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

@media (min-width: 640px) {
  .edit-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
