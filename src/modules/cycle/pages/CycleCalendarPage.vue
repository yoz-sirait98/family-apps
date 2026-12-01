<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronLeft, ChevronRight, Info } from 'lucide-vue-next'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import CycleCalendar from '@/modules/cycle/components/CycleCalendar.vue'
import CycleDayPanel from '@/modules/cycle/components/CycleDayPanel.vue'
import CycleStartForm from '@/modules/cycle/components/CycleStartForm.vue'
import CycleSubNav from '@/modules/cycle/components/CycleSubNav.vue'
import { useToast } from '@/composables/useToast'
import { useCycleStore } from '@/modules/cycle/stores/cycle'
import {
  buildMonthGrid,
  formatFullDate,
  getTodayIso,
  isValidIsoDate,
  shiftMonth
} from '@/modules/cycle/services/cycleService'
import type { SaveCycleDayLogInput } from '@/modules/cycle/types/cycle'

const route = useRoute()
const cycleStore = useCycleStore()
const toast = useToast()

const todayIso = computed(() => cycleStore.todayIso)

function resolveInitialDate(): string {
  const queryDate = route.query.date
  return typeof queryDate === 'string' && isValidIsoDate(queryDate) ? queryDate : getTodayIso()
}

function monthOf(iso: string): { year: number; monthIndex: number } {
  return { year: Number(iso.slice(0, 4)), monthIndex: Number(iso.slice(5, 7)) - 1 }
}

const initialDate = resolveInitialDate()
const month = ref(monthOf(initialDate))
const selectedIso = ref(initialDate)
const saving = ref(false)
const startSaving = ref(false)
const deleteLogId = ref<string | null>(null)
const deleting = ref(false)

const grid = computed(() =>
  buildMonthGrid(
    month.value.year,
    month.value.monthIndex,
    cycleStore.periods,
    cycleStore.prediction,
    cycleStore.dayLogs,
    todayIso.value
  )
)

const monthLabel = computed(() => grid.value.label)

onMounted(() => {
  void cycleStore.ensureLoaded()
})

function retryLoad(): void {
  const target = cycleStore.memberId
  if (target) void cycleStore.loadForMember(target)
}

function goMonth(delta: number): void {
  month.value = shiftMonth(month.value.year, month.value.monthIndex, delta)
}

function goToday(): void {
  month.value = monthOf(todayIso.value)
  selectedIso.value = todayIso.value
}

function selectDay(iso: string): void {
  selectedIso.value = iso
}

async function handleStart(dateIso: string, fromForm = false): Promise<void> {
  if (fromForm) startSaving.value = true
  else saving.value = true
  try {
    await cycleStore.startPeriod(dateIso)
    selectedIso.value = dateIso
    month.value = monthOf(dateIso)
    toast.success('Hari pertama haid tersimpan.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal mencatat hari pertama haid.')
  } finally {
    startSaving.value = false
    saving.value = false
  }
}

async function handleEnd(periodId: string, dateIso: string): Promise<void> {
  saving.value = true
  try {
    await cycleStore.endPeriod(periodId, dateIso)
    toast.success(`Haid ditandai selesai pada ${formatFullDate(dateIso)}.`)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menandai haid selesai.')
  } finally {
    saving.value = false
  }
}

async function handleSaveLog(payload: SaveCycleDayLogInput): Promise<void> {
  saving.value = true
  try {
    await cycleStore.saveDayLog(payload)
    toast.success('Catatan gejala tersimpan.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan catatan gejala.')
  } finally {
    saving.value = false
  }
}

function requestDeleteLog(logId: string): void {
  deleteLogId.value = logId
}

async function confirmDeleteLog(): Promise<void> {
  const logId = deleteLogId.value
  if (!logId) return
  deleting.value = true
  try {
    await cycleStore.deleteDayLog(logId)
    toast.success('Catatan gejala dihapus.')
    deleteLogId.value = null
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menghapus catatan gejala.')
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
        <h1>Kalender Siklus</h1>
        <p>
          Pilih tanggal untuk mencatat haid atau gejala.
          <template v-if="cycleStore.memberName">Untuk {{ cycleStore.memberName }}.</template>
        </p>
      </div>
    </header>

    <LoadingState v-if="cycleStore.loading && !cycleStore.loaded" message="Memuat kalender siklus..." />

    <ErrorState
      v-else-if="cycleStore.error"
      title="Kalender belum bisa dimuat"
      :message="cycleStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <template v-else-if="cycleStore.loaded">
      <CycleStartForm
        v-if="!cycleStore.prediction.hasData"
        :saving="startSaving"
        title="Belum ada catatan haid"
        message="Catat hari pertama haid terakhir agar kalender bisa menandai perkiraan haid, masa subur, dan ovulasi berikutnya."
        @submit="handleStart($event, true)"
      />

      <section class="month-card" aria-labelledby="cycle-month-title">
        <div class="month-nav">
          <button type="button" class="icon-btn" aria-label="Bulan sebelumnya" @click="goMonth(-1)">
            <ChevronLeft :size="20" aria-hidden="true" />
          </button>
          <h2 id="cycle-month-title" class="month-label" aria-live="polite">{{ monthLabel }}</h2>
          <button type="button" class="icon-btn" aria-label="Bulan berikutnya" @click="goMonth(1)">
            <ChevronRight :size="20" aria-hidden="true" />
          </button>
        </div>

        <button type="button" class="text-link month-today" @click="goToday">Kembali ke bulan ini</button>

        <CycleCalendar :grid="grid" :selected-iso="selectedIso" @select="selectDay" />

        <ul class="legend" aria-label="Keterangan tanda kalender">
          <li class="legend-item">
            <span class="swatch swatch--period" aria-hidden="true"></span>
            <span>Haid tercatat</span>
          </li>
          <li class="legend-item">
            <span class="swatch swatch--predicted" aria-hidden="true"></span>
            <span>Perkiraan haid</span>
          </li>
          <li class="legend-item">
            <span class="swatch swatch--fertile" aria-hidden="true"></span>
            <span>Masa subur (perkiraan)</span>
          </li>
          <li class="legend-item">
            <span class="swatch swatch--ovulation" aria-hidden="true"></span>
            <span>Perkiraan ovulasi</span>
          </li>
          <li class="legend-item">
            <span class="swatch swatch--log" aria-hidden="true"></span>
            <span>Ada catatan gejala</span>
          </li>
        </ul>
      </section>

      <CycleDayPanel
        :selected-iso="selectedIso"
        :periods="cycleStore.periods"
        :prediction="cycleStore.prediction"
        :logs="cycleStore.dayLogs"
        :saving="saving"
        @start-period="handleStart($event)"
        @end-period="handleEnd"
        @save-log="handleSaveLog"
        @delete-log="requestDeleteLog"
      />

      <aside class="cycle-note" aria-label="Catatan tentang perkiraan">
        <span class="cycle-note__icon" aria-hidden="true"><Info :size="18" aria-hidden="true" /></span>
        <p>
          Tanda putus-putus dan masa subur adalah perkiraan dari rata-rata siklus, bukan hasil pengukuran.
          Hari haid yang Anda catat selalu ditampilkan lebih tegas daripada perkiraan.
        </p>
      </aside>
    </template>

    <ConfirmDialog
      :open="deleteLogId !== null"
      title="Hapus catatan gejala?"
      message="Catatan gejala pada tanggal ini akan dihapus permanen. Catatan haid tidak ikut terhapus."
      confirm-label="Hapus catatan"
      cancel-label="Batal"
      danger
      :busy="deleting"
      @confirm="confirmDeleteLog"
      @cancel="deleteLogId = null"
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

.month-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  /* Padding mendatar dihapus di ponsel agar tujuh kolom kalender tetap
     mencapai target sentuh 44px; elemen lain diberi padding sendiri. */
  padding: var(--space-4) 0;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.month-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding-inline: var(--space-4);
}

.month-label {
  font-size: var(--text-lg);
  text-align: center;
}

.icon-btn {
  display: inline-grid;
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
}

.icon-btn:hover {
  background: var(--color-primary-soft);
}

.month-today {
  align-self: flex-start;
  margin-inline: var(--space-4);
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  margin: var(--space-2) 0 0;
  padding: var(--space-3) var(--space-4) 0;
  list-style: none;
  border-top: 1px solid var(--color-border);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.swatch {
  flex: none;
  width: 1rem;
  height: 1rem;
  border-radius: var(--radius-sm);
}

.swatch--period {
  background: var(--color-cycle);
}

.swatch--predicted {
  background: var(--color-cycle-soft);
  border: 2px dashed var(--color-cycle);
}

.swatch--fertile {
  background: var(--color-primary-soft);
  border: 1px solid var(--color-primary);
}

.swatch--ovulation {
  background: transparent;
  border: 2px solid var(--color-primary-strong);
  border-radius: var(--radius-pill);
}

.swatch--log {
  width: 0.5rem;
  height: 0.5rem;
  margin-inline: 0.25rem;
  background: var(--color-text-muted);
  border-radius: var(--radius-pill);
}

.cycle-note {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  padding: var(--space-3);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  background: var(--color-surface-muted);
  border-radius: var(--radius-md);
}

.cycle-note__icon {
  flex: none;
  margin-top: 1px;
  color: var(--color-primary-strong);
}

@media (min-width: 640px) {
  .month-card {
    padding: var(--space-5);
  }

  .month-nav,
  .legend {
    padding-inline: 0;
  }

  .month-today {
    margin-inline: 0;
  }
}
</style>
