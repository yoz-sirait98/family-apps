<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  CalendarDays,
  CalendarPlus,
  Check,
  History,
  Info,
  Users
} from 'lucide-vue-next'
import CycleMemberPicker from '@/modules/cycle/components/CycleMemberPicker.vue'
import CycleStartForm from '@/modules/cycle/components/CycleStartForm.vue'
import CycleSubNav from '@/modules/cycle/components/CycleSubNav.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useToast } from '@/composables/useToast'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useCycleStore } from '@/modules/cycle/stores/cycle'
import type { CyclePeriod } from '@/modules/cycle/types/cycle'
import {
  describeDaysUntil,
  diffDays,
  formatDateRange,
  formatMediumDate,
  getCycleProgressPercent,
  getPeriodDurationDays,
  getPhaseOption
} from '@/modules/cycle/services/cycleService'

interface PhaseSegment {
  key: string
  label: string
  days: number
  percent: number
}

const householdStore = useHouseholdStore()
const cycleStore = useCycleStore()
const toast = useToast()

const todayIso = computed(() => cycleStore.todayIso)
const startSaving = ref(false)
const actionBusy = ref<'start' | 'end' | null>(null)

const prediction = computed(() => cycleStore.prediction)
const phaseOption = computed(() => getPhaseOption(prediction.value.phase))
const progressPercent = computed(() =>
  getCycleProgressPercent(prediction.value.cycleDay, prediction.value.averageCycleLength)
)
const markerLeft = computed(() => Math.min(98, Math.max(0, progressPercent.value)))

/**
 * Membagi satu siklus menjadi fase berdasarkan perkiraan hari ovulasi.
 * Segmen dipakai sebagai penanda visual; teks legenda tetap menyebut jumlah
 * hari agar makna tidak bergantung pada warna saja.
 */
const cycleSegments = computed<PhaseSegment[]>(() => {
  const current = prediction.value
  if (!current.hasData || !current.lastPeriodStart || !current.windows[0]) return []
  const total = Math.max(1, current.averageCycleLength)
  const menstrualDays = Math.min(total, current.averagePeriodLength)
  const fertileStartDay = diffDays(current.lastPeriodStart, current.windows[0].fertileStart) + 1
  const fertileEndDay = diffDays(current.lastPeriodStart, current.windows[0].fertileEnd) + 1
  const follicularDays = Math.max(0, fertileStartDay - menstrualDays - 1)
  const fertileDays = Math.max(
    0,
    Math.min(total, fertileEndDay) - Math.max(menstrualDays, fertileStartDay - 1)
  )
  const lutealDays = Math.max(0, total - menstrualDays - follicularDays - fertileDays)

  const segments = [
    { key: 'menstrual', label: 'Haid', days: menstrualDays },
    { key: 'follicular', label: 'Folikuler', days: follicularDays },
    { key: 'fertile', label: 'Masa subur', days: fertileDays },
    { key: 'luteal', label: 'Luteal', days: lutealDays }
  ]

  return segments
    .filter((segment) => segment.days > 0)
    .map((segment) => ({ ...segment, percent: (segment.days / total) * 100 }))
})

const trackLabel = computed(() => {
  if (cycleSegments.value.length === 0) return 'Belum ada data siklus.'
  const parts = cycleSegments.value.map((segment) => `${segment.label} ${segment.days} hari`)
  return `Perkiraan fase siklus ${prediction.value.averageCycleLength} hari: ${parts.join(', ')}. Hari ini hari ke-${prediction.value.cycleDay}.`
})
const startedToday = computed(() =>
  cycleStore.periods.some((period) => period.startedOn === todayIso.value)
)
const canStartToday = computed(() => !prediction.value.activePeriod && !startedToday.value)
const recentPeriods = computed(() => cycleStore.periodsNewestFirst.slice(0, 3))
const basisLabel = computed(() =>
  prediction.value.basisCount > 0
    ? `Dihitung dari ${prediction.value.basisCount} siklus terakhir`
    : 'Memakai panjang siklus bawaan karena riwayat masih sedikit'
)
const nextRangeLabel = computed(() => {
  if (!prediction.value.nextPeriodStart) return 'Belum bisa diperkirakan'
  return formatDateRange(
    prediction.value.nextPeriodStart,
    prediction.value.nextPeriodEnd ?? prediction.value.nextPeriodStart
  )
})

onMounted(() => {
  void cycleStore.ensureLoaded()
})

watch(
  () => householdStore.activeMembers.map((member) => member.id).join(','),
  () => {
    if (!cycleStore.loaded && !cycleStore.loading) {
      void cycleStore.ensureLoaded()
    }
  }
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

async function handleStart(dateIso: string, useFormSaving = false): Promise<void> {
  if (useFormSaving) startSaving.value = true
  else actionBusy.value = 'start'
  try {
    await cycleStore.startPeriod(dateIso)
    toast.success('Hari pertama haid tersimpan. Perkiraan siklus diperbarui.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal mencatat hari pertama haid.')
  } finally {
    startSaving.value = false
    actionBusy.value = null
  }
}

async function handleEndToday(): Promise<void> {
  const active = prediction.value.activePeriod
  if (!active) return
  actionBusy.value = 'end'
  try {
    await cycleStore.endPeriod(active.id, todayIso.value)
    toast.success('Haid ditandai selesai hari ini.')
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal menandai haid selesai.')
  } finally {
    actionBusy.value = null
  }
}

function periodDurationLabel(period: CyclePeriod): string {
  const duration = getPeriodDurationDays(period)
  return duration === null ? 'Durasi belum lengkap' : `${duration} hari`
}
</script>

<template>
  <div class="cycle-page">
    <CycleSubNav />

    <header class="cycle-hero">
      <div class="cycle-hero__text">
        <h1>Siklus Haid</h1>
        <p>Catatan pribadi untuk memahami pola haid, gejala, dan perkiraan siklus berikutnya.</p>
      </div>

      <CycleMemberPicker
        :members="householdStore.activeMembers"
        :model-value="cycleStore.memberId"
        @update:model-value="handleMemberChange"
      />
    </header>

    <LoadingState v-if="cycleStore.loading && !cycleStore.loaded" message="Memuat data siklus..." />

    <ErrorState
      v-else-if="cycleStore.error"
      title="Data siklus belum bisa dimuat"
      :message="cycleStore.error"
      retry-label="Coba lagi"
      @retry="retryLoad"
    />

    <EmptyState
      v-else-if="householdStore.activeMembers.length === 0"
      title="Belum ada anggota keluarga"
      message="Tambahkan profil anggota keluarga di Pengaturan agar siklus bisa dicatat untuk orang yang tepat."
      :icon="Users"
    >
      <RouterLink to="/settings" class="btn-app btn-app--primary">Buka Pengaturan Keluarga</RouterLink>
    </EmptyState>

    <template v-else-if="cycleStore.loaded">
      <CycleStartForm
        v-if="!prediction.hasData"
        :saving="startSaving"
        title="Catat hari pertama haid untuk mulai memantau"
        message="Setelah dua catatan, aplikasi bisa memperkirakan haid berikutnya, masa subur, dan panjang siklus rata-rata."
        @submit="handleStart($event, true)"
      />

      <template v-else>
        <div class="cycle-overview">
          <section class="status-card" aria-labelledby="cycle-status-title">
            <div class="status-card__head">
              <p class="status-eyebrow">Siklus saat ini</p>
              <h2 id="cycle-status-title" class="status-day">
                Hari ke-{{ prediction.cycleDay }}
                <span class="status-day__of">dari ±{{ prediction.averageCycleLength }} hari</span>
              </h2>
              <p class="status-last">
                Haid terakhir mulai {{ formatMediumDate(prediction.lastPeriodStart ?? todayIso) }}
              </p>
            </div>

            <div class="status-phase">
              <span class="phase-badge" :class="`phase-badge--${prediction.phase}`">
                {{ phaseOption.label }}
              </span>
              <p class="phase-summary">{{ phaseOption.summary }}</p>
            </div>

            <div class="cycle-track">
              <div class="cycle-track__bar" role="img" :aria-label="trackLabel">
                <span
                  v-for="segment in cycleSegments"
                  :key="segment.key"
                  class="cycle-seg"
                  :class="`cycle-seg--${segment.key}`"
                  :style="{ width: `${segment.percent}%` }"
                  aria-hidden="true"
                ></span>
                <span class="cycle-track__marker" :style="{ left: `${markerLeft}%` }" aria-hidden="true"></span>
              </div>

              <ul class="cycle-legend" aria-hidden="true">
                <li v-for="segment in cycleSegments" :key="segment.key" class="cycle-legend__item">
                  <span class="legend-dot" :class="`legend-dot--${segment.key}`"></span>
                  {{ segment.label }} {{ segment.days }} hari
                </li>
              </ul>

              <p class="cycle-track__caption">
                Hari ke-{{ prediction.cycleDay }} dari ±{{ prediction.averageCycleLength }} hari (perkiraan)
              </p>
            </div>

            <p v-if="prediction.isLate" class="status-warning" role="status">
              Haid diperkirakan {{ prediction.lateDays }} hari lalu. Catat tanggal mulai yang sebenarnya agar
              perkiraan kembali akurat.
            </p>
            <p v-else-if="prediction.hasOverdueOpenPeriod" class="status-warning" role="status">
              Ada catatan haid yang belum ditutup. Lengkapi tanggal selesainya di Riwayat agar durasi haid ikut
              dihitung.
            </p>
            <p v-else-if="prediction.isStale" class="status-warning" role="status">
              Catatan terakhir sudah cukup lama, jadi perkiraan ini kurang akurat.
            </p>
          </section>

          <section class="next-card" :class="{ 'next-card--late': prediction.isLate }" aria-labelledby="cycle-next-title">
            <p class="status-eyebrow">Perkiraan berikutnya</p>
            <h2 id="cycle-next-title" class="next-date">
              {{ prediction.nextPeriodStart ? formatMediumDate(prediction.nextPeriodStart) : 'Belum tersedia' }}
            </h2>
            <p class="next-count">{{ describeDaysUntil(prediction.daysUntilNextPeriod) }}</p>
            <p class="next-range">
              Rentang wajar {{ nextRangeLabel }}
              <span class="next-confidence">(±{{ prediction.confidenceDays }} hari)</span>
            </p>
            <p class="next-basis">{{ basisLabel }}</p>
          </section>
        </div>

        <div class="cycle-actions">
          <button
            v-if="canStartToday"
            type="button"
            class="btn-app btn-app--primary"
            :disabled="actionBusy === 'start'"
            @click="handleStart(todayIso)"
          >
            <CalendarPlus :size="18" aria-hidden="true" />
            <span>{{ actionBusy === 'start' ? 'Menyimpan...' : 'Catat haid mulai hari ini' }}</span>
          </button>

          <button
            v-else-if="prediction.activePeriod"
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="actionBusy === 'end'"
            @click="handleEndToday"
          >
            <Check :size="18" aria-hidden="true" />
            <span>{{ actionBusy === 'end' ? 'Menyimpan...' : 'Tandai haid selesai hari ini' }}</span>
          </button>

          <RouterLink :to="{ name: 'cycle-calendar', query: { date: todayIso } }" class="btn-app btn-app--ghost">
            <CalendarDays :size="18" aria-hidden="true" />
            <span>Catat gejala hari ini</span>
          </RouterLink>

          <RouterLink :to="{ name: 'cycle-history' }" class="btn-app btn-app--ghost">
            <History :size="18" aria-hidden="true" />
            <span>Riwayat siklus</span>
          </RouterLink>
        </div>

        <section class="stat-strip" aria-labelledby="cycle-stats-title">
          <h2 id="cycle-stats-title" class="sr-only">Ringkasan pola siklus</h2>
          <dl class="stat-grid">
            <div class="stat-item">
              <dt>Rata-rata siklus</dt>
              <dd>{{ prediction.averageCycleLength }} hari</dd>
            </div>
            <div class="stat-item">
              <dt>Rata-rata haid</dt>
              <dd>{{ prediction.averagePeriodLength }} hari</dd>
            </div>
            <div class="stat-item">
              <dt>Variasi panjang</dt>
              <dd>{{ prediction.stats.variationDays === null ? 'Belum cukup data' : `${prediction.stats.variationDays} hari` }}</dd>
            </div>
            <div class="stat-item">
              <dt>Siklus tercatat</dt>
              <dd>{{ prediction.stats.loggedCycleCount }}</dd>
            </div>
          </dl>
          <p v-if="prediction.isIrregular" class="stat-note">
            Panjang siklus Anda cukup bervariasi, sehingga perkiraan bisa bergeser lebih jauh dari rentang di atas.
          </p>
        </section>

        <section class="recent-section" aria-labelledby="cycle-recent-title">
          <div class="section-head">
            <h2 id="cycle-recent-title">Haid terakhir</h2>
            <RouterLink :to="{ name: 'cycle-history' }" class="text-link">
              Lihat semua<span class="sr-only"> catatan haid</span>
            </RouterLink>
          </div>

          <ul class="recent-list">
            <li v-for="period in recentPeriods" :key="period.id" class="list-card">
              <div class="recent-main">
                <strong class="recent-range">
                  {{ formatDateRange(period.startedOn, period.endedOn ?? period.startedOn) }}
                </strong>
                <p class="recent-meta">
                  {{ periodDurationLabel(period) }} · mulai {{ formatMediumDate(period.startedOn) }}
                </p>
              </div>
              <span
                class="status-pill"
                :class="period.endedOn ? 'status-pill--success' : 'status-pill--muted'"
              >
                {{ period.endedOn ? 'Selesai' : 'Belum ditutup' }}
              </span>
            </li>
          </ul>
        </section>

        <aside class="cycle-note" aria-label="Catatan tentang perkiraan">
          <span class="cycle-note__icon" aria-hidden="true"><Info :size="18" aria-hidden="true" /></span>
          <p>
            Perkiraan dihitung dari rata-rata catatan Anda dan bisa bergeser, terutama bila siklus tidak teratur.
            Perkiraan ini bukan alat kontrasepsi dan bukan pengganti pemeriksaan medis.
          </p>
        </aside>
      </template>
    </template>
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

.cycle-hero__text h1 {
  font-size: var(--text-2xl);
}

.cycle-hero__text p {
  max-width: 34rem;
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.cycle-overview {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.status-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-5);
  background: var(--tone-rose);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.status-eyebrow {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-cycle-strong);
}

.status-day {
  margin-top: 2px;
  font-size: var(--text-xl);
  letter-spacing: -0.02em;
}

.status-day__of {
  display: block;
  margin-top: 2px;
  font-family: var(--font-body);
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--color-text-muted);
  letter-spacing: 0;
}

.status-last {
  margin-top: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.status-phase {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.phase-badge {
  display: inline-flex;
  align-self: flex-start;
  padding: 2px var(--space-3);
  font-size: var(--text-xs);
  font-weight: 700;
  border-radius: var(--radius-pill);
}

.phase-badge--menstrual {
  color: var(--color-cycle-strong);
  background: var(--color-cycle-soft);
  border: 1px solid var(--color-cycle);
}

.phase-badge--fertile {
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border: 1px solid var(--color-primary);
}

.phase-badge--follicular {
  color: var(--color-primary-strong);
  background: var(--color-surface);
  border: 1px solid var(--color-primary);
}

.phase-badge--luteal {
  color: var(--color-warning-icon);
  background: var(--tone-butter);
  border: 1px solid var(--color-warning-icon);
}

.phase-summary {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.cycle-track__bar {
  position: relative;
  display: flex;
  height: 0.75rem;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-pill);
  overflow: hidden;
}

.cycle-seg {
  height: 100%;
}

.cycle-seg--menstrual {
  background: var(--color-cycle);
}

.cycle-seg--follicular {
  background: var(--color-primary-soft);
}

.cycle-seg--fertile {
  background: var(--color-primary);
}

.cycle-seg--luteal {
  background: var(--tone-butter);
}

/* Penanda hari ini memakai garis gelap netral agar terbaca di semua warna fase */
.cycle-track__marker {
  position: absolute;
  top: -2px;
  bottom: -2px;
  width: 3px;
  margin-left: -1px;
  background: var(--color-heading);
  border-radius: var(--radius-pill);
}

.cycle-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  margin: var(--space-2) 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.6875rem;
  color: var(--color-text-muted);
}

.cycle-legend__item {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
}

.legend-dot {
  display: inline-block;
  flex: none;
  width: 0.5rem;
  height: 0.5rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
}

.legend-dot--menstrual {
  background: var(--color-cycle);
  border-color: var(--color-cycle-strong);
}

.legend-dot--follicular {
  background: var(--color-primary-soft);
}

.legend-dot--fertile {
  background: var(--color-primary);
  border-color: var(--color-primary-strong);
}

.legend-dot--luteal {
  background: var(--tone-butter);
}

.cycle-track__caption {
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.status-warning {
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-sm);
  color: var(--color-warning-icon);
  background: var(--tone-butter);
  border-radius: var(--radius-md);
}

.next-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.next-card--late {
  background: var(--tone-butter);
}

.next-date {
  font-size: var(--text-xl);
  letter-spacing: -0.02em;
}

.next-count {
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-cycle-strong);
}

.next-range {
  margin-top: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.next-confidence {
  white-space: nowrap;
}

.next-basis {
  margin-top: var(--space-1);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.cycle-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.stat-strip {
  padding: var(--space-4) 0;
  border-top: 1px solid var(--color-border);
  border-bottom: 1px solid var(--color-border);
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4) var(--space-3);
  margin: 0;
}

.stat-item dt {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.stat-item dd {
  margin: var(--space-1) 0 0;
  font-family: var(--font-heading);
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-heading);
}

.stat-note {
  margin-top: var(--space-3);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.section-head h2 {
  font-size: var(--text-lg);
}

.recent-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: var(--space-3) 0 0;
  padding: 0;
  list-style: none;
}

.recent-main {
  min-width: 0;
}

.recent-range {
  font-size: var(--text-base);
  color: var(--color-heading);
}

.recent-meta {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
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
  .cycle-overview {
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 0.9fr);
  }

  .stat-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
