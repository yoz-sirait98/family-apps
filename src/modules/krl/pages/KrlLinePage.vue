<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, ArrowRight, TrainFront } from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useKrlStore } from '@/modules/krl/stores/krl'
import {
  formatStationName,
  getLineOverview,
  type KrlTimetableIndex
} from '@/modules/krl/services/krlService'
import type { KrlLinePattern } from '@/modules/krl/types/krl'

const route = useRoute()
const store = useKrlStore()

const routeId = computed(() => {
  const raw = route.params.routeId
  return Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? '')
})

const index = computed(() => store.timetableIndex)

const overview = computed(() => {
  const idx = index.value
  if (!idx) return null
  return getLineOverview(idx, routeId.value)
})

const trunkPattern = computed<KrlLinePattern | null>(() => overview.value?.patterns[0] ?? null)

const otherPatterns = computed(() => {
  const patterns = overview.value?.patterns ?? []
  return patterns.slice(1, 7)
})

const hiddenPatternCount = computed(() =>
  Math.max(0, (overview.value?.patterns.length ?? 0) - 1 - otherPatterns.value.length)
)

function stationLabel(idx: KrlTimetableIndex, stationId: string): string {
  const station = idx.stationById.get(stationId)
  return station ? formatStationName(station.name) : stationId
}

function patternName(idx: KrlTimetableIndex, pattern: KrlLinePattern): string {
  const first = pattern.stationIds[0]
  const last = pattern.stationIds[pattern.stationIds.length - 1]
  const firstLabel = first ? stationLabel(idx, first) : ''
  const lastLabel = last ? stationLabel(idx, last) : ''
  return `${firstLabel} → ${lastLabel}`
}

onMounted(() => {
  void store.loadTimetable()
})
</script>

<template>
  <div class="krl-line-page">
    <RouterLink :to="{ name: 'krl' }" class="text-link krl-back">
      <ArrowLeft :size="16" aria-hidden="true" />
      Kereta KRL
    </RouterLink>

    <LoadingState
      v-if="store.timetableLoading && !store.timetableLoaded"
      message="Memuat rute jalur..."
    />

    <ErrorState
      v-else-if="store.timetableError"
      title="Rute jalur belum bisa dimuat"
      :message="store.timetableError"
      retry-label="Coba lagi"
      @retry="store.loadTimetable()"
    />

    <template v-else-if="index">
      <EmptyState
        v-if="!overview"
        title="Jalur tidak ditemukan"
        message="Jalur yang kamu buka tidak ada di data jadwal. Kembali ke halaman Kereta KRL untuk memilih jalur yang tersedia."
        :icon="TrainFront"
      >
        <RouterLink :to="{ name: 'krl' }" class="btn-app btn-app--primary">Kembali ke Kereta KRL</RouterLink>
      </EmptyState>

      <template v-else>
        <header class="line-hero">
          <span
            class="line-hero__mark"
            :style="{ backgroundColor: overview.line.color }"
            aria-hidden="true"
          ></span>
          <div>
            <h1>{{ overview.line.name }}</h1>
            <p class="line-hero__meta">
              {{ overview.tripCount }} jadwal · {{ overview.stationCount }} stasiun · jadwal hari kerja
            </p>
          </div>
        </header>

        <section v-if="trunkPattern" class="trunk card-surface" aria-labelledby="krl-trunk-title">
          <div class="trunk__head">
            <div>
              <p class="trunk__kicker">Rute utama</p>
              <h2 id="krl-trunk-title">{{ patternName(index, trunkPattern) }}</h2>
            </div>
            <span class="status-pill status-pill--muted">{{ trunkPattern.tripCount }} jadwal</span>
          </div>

          <ol class="stop-list" :style="{ color: overview.line.color }">
            <li v-for="stationId in trunkPattern.stationIds" :key="stationId" class="stop-item">
              <span class="stop-item__name">{{ stationLabel(index, stationId) }}</span>
              <span class="stop-item__code">{{ stationId }}</span>
            </li>
          </ol>

          <p class="trunk__hint">
            Urutan pola perjalanan dengan perhentian terbanyak pada data jadwal. Perjalanan aktual
            bisa lebih singkat atau memakai cabang lain.
          </p>
        </section>

        <section
          v-if="otherPatterns.length > 0"
          class="patterns"
          aria-labelledby="krl-patterns-title"
        >
          <div class="patterns__head">
            <h2 id="krl-patterns-title">Pola perjalanan lain</h2>
            <p>Rangkaian dengan urutan perhentian berbeda pada jalur yang sama.</p>
          </div>

          <details v-for="pattern in otherPatterns" :key="pattern.stationIds.join('-')" class="pattern">
            <summary class="pattern__summary">
              <span class="pattern__name">{{ patternName(index, pattern) }}</span>
              <span class="pattern__meta">{{ pattern.tripCount }} jadwal · {{ pattern.stationIds.length }} stasiun</span>
            </summary>
            <ol class="stop-list stop-list--compact" :style="{ color: overview.line.color }">
              <li v-for="stationId in pattern.stationIds" :key="stationId" class="stop-item">
                <span class="stop-item__name">{{ stationLabel(index, stationId) }}</span>
                <span class="stop-item__code">{{ stationId }}</span>
              </li>
            </ol>
          </details>

          <p v-if="hiddenPatternCount > 0" class="patterns__more">
            {{ hiddenPatternCount }} pola lain yang lebih pendek tidak ditampilkan di sini.
          </p>
        </section>

        <RouterLink :to="{ name: 'krl' }" class="text-link krl-line-page__search">
          Cari jadwal keberangkatan
          <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
      </template>
    </template>
  </div>
</template>

<style scoped>
.krl-line-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.krl-back {
  align-self: flex-start;
}

.line-hero {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
}

.line-hero__mark {
  flex: 0 0 0.5rem;
  width: 0.5rem;
  align-self: stretch;
  min-height: 3rem;
  border-radius: var(--radius-pill);
}

.line-hero h1 {
  font-size: var(--text-2xl);
  letter-spacing: -0.03em;
}

.line-hero__meta {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.trunk {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.trunk__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-2);
}

.trunk__kicker {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
}

.trunk__head h2 {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.trunk__hint {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.stop-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
}

.stop-item {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2);
  padding: 0.4rem 0 0.4rem 1.6rem;
  font-size: var(--text-sm);
}

/* Garis rel vertikal dan titik stasiun memakai warna jalur (currentColor dari elemen daftar). */
.stop-item::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0.5rem;
  width: 2px;
  background: currentColor;
  opacity: 0.45;
}

.stop-item:first-child::before {
  top: 50%;
}

.stop-item:last-child::before {
  bottom: 50%;
}

.stop-item::after {
  content: '';
  position: absolute;
  top: 50%;
  left: calc(0.5rem + 1px);
  width: 0.7rem;
  height: 0.7rem;
  transform: translate(-50%, -50%);
  background: var(--color-surface);
  border: 2px solid currentColor;
  border-radius: var(--radius-pill);
  box-sizing: border-box;
}

.stop-item__name {
  font-weight: 600;
  color: var(--color-heading);
}

.stop-item__code {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.stop-list--compact .stop-item {
  padding-top: 0.25rem;
  padding-bottom: 0.25rem;
}

.patterns {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.patterns__head h2 {
  font-size: var(--text-xl);
  letter-spacing: -0.02em;
}

.patterns__head p {
  margin-top: var(--space-1);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.pattern {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.pattern__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: var(--touch-target);
  padding: var(--space-3);
  cursor: pointer;
  list-style: none;
}

.pattern__summary::-webkit-details-marker {
  display: none;
}

.pattern__name {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.pattern__meta {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.pattern[open] .pattern__summary {
  border-bottom: 1px solid var(--color-border);
}

.pattern .stop-list {
  padding: var(--space-3);
}

.patterns__more {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.krl-line-page__search {
  align-self: flex-start;
}

@media (min-width: 640px) {
  .krl-line-page {
    gap: var(--space-6);
  }
}
</style>
