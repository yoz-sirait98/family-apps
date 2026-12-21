<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, TrainFront } from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
import ErrorState from '@/components/common/ErrorState.vue'
import LoadingState from '@/components/common/LoadingState.vue'
import { useKrlStore } from '@/modules/krl/stores/krl'
import { formatServiceTime, getTripDetail } from '@/modules/krl/services/krlService'

interface StopRow {
  stationId: string
  stationName: string
  mainTime: string
  mainKind: 'Berangkat' | 'Tiba'
  dwell: string | null
}

const route = useRoute()
const store = useKrlStore()

const tripId = computed(() => {
  const raw = route.params.tripId
  return Array.isArray(raw) ? (raw[0] ?? '') : (raw ?? '')
})

const index = computed(() => store.timetableIndex)

const detail = computed(() => {
  const idx = index.value
  if (!idx) return null
  return getTripDetail(idx, tripId.value)
})

const stopRows = computed<StopRow[]>(() => {
  const current = detail.value
  if (!current) return []
  const lastIndex = current.stops.length - 1
  return current.stops.map((stop, position) => {
    if (position === 0) {
      return {
        stationId: stop.stationId,
        stationName: stop.stationName,
        mainTime: formatServiceTime(stop.departureSec, true),
        mainKind: 'Berangkat',
        dwell: null
      }
    }
    if (position === lastIndex) {
      return {
        stationId: stop.stationId,
        stationName: stop.stationName,
        mainTime: formatServiceTime(stop.arrivalSec, true),
        mainKind: 'Tiba',
        dwell: null
      }
    }
    return {
      stationId: stop.stationId,
      stationName: stop.stationName,
      mainTime: formatServiceTime(stop.departureSec, true),
      mainKind: 'Berangkat',
      dwell:
        stop.arrivalSec !== stop.departureSec
          ? `Tiba ${formatServiceTime(stop.arrivalSec, true)}`
          : null
    }
  })
})

const journeySummary = computed(() => {
  const current = detail.value
  if (!current || current.stops.length === 0) return ''
  const first = current.stops[0]
  const last = current.stops[current.stops.length - 1]
  if (!first || !last) return ''
  return `Berangkat ${formatServiceTime(first.departureSec, true)} dari ${first.stationName} · tiba ${formatServiceTime(last.arrivalSec, true)} di ${last.stationName}`
})

onMounted(() => {
  void store.loadTimetable()
})
</script>

<template>
  <div class="krl-trip-page">
    <RouterLink :to="{ name: 'krl' }" class="text-link krl-back">
      <ArrowLeft :size="16" aria-hidden="true" />
      Kereta KRL
    </RouterLink>

    <LoadingState
      v-if="store.timetableLoading && !store.timetableLoaded"
      message="Memuat rute rangkaian..."
    />

    <ErrorState
      v-else-if="store.timetableError"
      title="Rute rangkaian belum bisa dimuat"
      :message="store.timetableError"
      retry-label="Coba lagi"
      @retry="store.loadTimetable()"
    />

    <template v-else-if="index">
      <EmptyState
        v-if="!detail"
        title="Rangkaian tidak ditemukan"
        message="Rangkaian yang kamu buka tidak ada di data jadwal. Kembali ke halaman Kereta KRL untuk mencari keberangkatan lain."
        :icon="TrainFront"
      >
        <RouterLink :to="{ name: 'krl' }" class="btn-app btn-app--primary">Kembali ke Kereta KRL</RouterLink>
      </EmptyState>

      <template v-else>
        <header class="trip-hero">
          <p class="trip-hero__line">
            <span
              class="trip-hero__mark"
              :style="{ backgroundColor: detail.line.color }"
              aria-hidden="true"
            ></span>
            {{ detail.line.name }}
          </p>
          <h1>KA {{ detail.trip.id }}</h1>
          <p class="trip-hero__headsign">Menuju {{ detail.headsignLabel }}</p>
          <p class="trip-hero__meta">{{ journeySummary }}</p>
        </header>

        <section class="trip-stops card-surface" aria-labelledby="krl-trip-stops-title">
          <div class="trip-stops__head">
            <h2 id="krl-trip-stops-title">Urutan perhentian</h2>
            <p>Jadwal hari kerja · waktu (+1) berarti setelah tengah malam.</p>
          </div>

          <ol class="stop-list" :style="{ color: detail.line.color }">
            <li v-for="row in stopRows" :key="row.stationId" class="stop-item">
              <span class="stop-item__time">
                {{ row.mainTime }}<span class="sr-only"> {{ row.mainKind.toLowerCase() }}</span>
              </span>
              <span class="stop-item__name">{{ row.stationName }}</span>
              <span class="stop-item__code">{{ row.stationId }}</span>
              <span v-if="row.dwell" class="stop-item__dwell">{{ row.dwell }}</span>
            </li>
          </ol>
        </section>

        <RouterLink
          :to="{ name: 'krl-line', params: { routeId: detail.line.id } }"
          class="text-link krl-trip-page__line-link"
        >
          Lihat jalur {{ detail.line.name }}
        </RouterLink>
      </template>
    </template>
  </div>
</template>

<style scoped>
.krl-trip-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.krl-back {
  align-self: flex-start;
}

.trip-hero__line {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-text-muted);
}

.trip-hero__mark {
  display: inline-block;
  width: 0.45rem;
  height: 1.1rem;
  border-radius: var(--radius-pill);
}

.trip-hero h1 {
  margin-top: var(--space-2);
  font-size: var(--text-2xl);
  letter-spacing: -0.03em;
}

.trip-hero__headsign {
  margin-top: var(--space-1);
  font-size: var(--text-lg);
  font-weight: 700;
  color: var(--color-heading);
}

.trip-hero__meta {
  margin-top: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.trip-stops {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.trip-stops__head h2 {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.trip-stops__head p {
  margin-top: var(--space-1);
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

.stop-item__time {
  font-weight: 700;
  color: var(--color-heading);
  font-variant-numeric: tabular-nums;
}

.stop-item__name {
  font-weight: 600;
  color: var(--color-heading);
}

.stop-item__code {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.stop-item__dwell {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.krl-trip-page__line-link {
  align-self: flex-start;
}

@media (min-width: 640px) {
  .krl-trip-page {
    gap: var(--space-6);
  }
}
</style>
