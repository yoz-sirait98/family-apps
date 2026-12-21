<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight } from 'lucide-vue-next'
import {
  formatDuration,
  formatHeadsign,
  formatServiceTime,
  formatStationName,
  type KrlTimetableIndex
} from '@/modules/krl/services/krlService'
import type { KrlItinerary } from '@/modules/krl/types/krl'

const props = withDefaults(
  defineProps<{
    index: KrlTimetableIndex
    itinerary: KrlItinerary
    showTripLinks?: boolean
  }>(),
  { showTripLinks: true }
)

function stationName(stationId: string): string {
  const station = props.index.stationById.get(stationId)
  return station ? formatStationName(station.name) : stationId
}

const legViews = computed(() =>
  props.itinerary.legs.map((leg) => {
    const line = props.index.lineById.get(leg.lineId)
    return {
      key: `${leg.tripId}-${leg.boardStationId}`,
      leg,
      lineName: line?.name ?? leg.lineId,
      lineColor: line?.color ?? 'var(--color-border-strong)',
      headsignLabel: formatHeadsign(props.index, leg.headsign),
      boardName: stationName(leg.boardStationId),
      alightName: stationName(leg.alightStationId),
      departLabel: formatServiceTime(leg.departSec, true),
      arriveLabel: formatServiceTime(leg.arriveSec, true)
    }
  })
)

/** Catatan transit setelah setiap leg kecuali leg terakhir. */
const transferNotes = computed(() => {
  const notes: { key: string; text: string }[] = []
  for (let i = 0; i < props.itinerary.legs.length - 1; i += 1) {
    const current = props.itinerary.legs[i]
    const next = props.itinerary.legs[i + 1]
    if (!current || !next) continue
    notes.push({
      key: `transfer-${current.alightStationId}-${i}`,
      text: `Transit di ${stationName(current.alightStationId)} · menunggu ${formatDuration(current.arriveSec, next.departSec)}`
    })
  }
  return notes
})
</script>

<template>
  <article class="itinerary card-surface">
    <div class="itinerary__top">
      <p class="itinerary__timeline">
        <span class="itinerary__time">{{ formatServiceTime(itinerary.departSec, true) }}</span>
        <ArrowRight class="itinerary__arrow" :size="18" aria-hidden="true" />
        <span class="itinerary__time">{{ formatServiceTime(itinerary.arriveSec, true) }}</span>
        <span class="itinerary__duration">{{ formatDuration(itinerary.departSec, itinerary.arriveSec) }}</span>
      </p>
      <span class="status-pill" :class="{ 'status-pill--muted': itinerary.kind !== 'direct' }">
        {{ itinerary.kind === 'direct' ? 'Langsung' : '1 transit' }}
      </span>
    </div>

    <ol class="itinerary__legs">
      <template v-for="(view, idx) in legViews" :key="view.key">
        <li class="leg">
          <span class="leg__line-mark" :style="{ backgroundColor: view.lineColor }" aria-hidden="true"></span>
          <div class="leg__body">
            <p class="leg__route">
              <strong>{{ view.boardName }}</strong> → <strong>{{ view.alightName }}</strong>
            </p>
            <p class="leg__meta">{{ view.lineName }} · KA {{ view.leg.tripId }} menuju {{ view.headsignLabel }}</p>
            <p v-if="legViews.length > 1" class="leg__meta">
              Berangkat {{ view.departLabel }} · tiba {{ view.arriveLabel }}
            </p>
            <RouterLink
              v-if="showTripLinks"
              :to="{ name: 'krl-trip', params: { tripId: view.leg.tripId } }"
              class="text-link leg__link"
            >
              Rute rangkaian<span class="sr-only"> KA {{ view.leg.tripId }}</span>
              <ArrowRight :size="16" aria-hidden="true" />
            </RouterLink>
          </div>
        </li>
        <li v-if="idx < legViews.length - 1 && transferNotes[idx]" class="leg-transfer">
          {{ transferNotes[idx]?.text }}
        </li>
      </template>
    </ol>
  </article>
</template>

<style scoped>
.itinerary {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
}

.itinerary__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.itinerary__timeline {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-2);
}

.itinerary__time {
  font: 800 var(--text-xl) / 1.1 var(--font-heading);
  color: var(--color-heading);
  letter-spacing: -0.02em;
}

.itinerary__arrow {
  align-self: center;
  color: var(--color-text-muted);
}

.itinerary__duration {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-text-muted);
}

.itinerary__legs {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.leg {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
}

.leg__line-mark {
  flex: 0 0 0.35rem;
  width: 0.35rem;
  align-self: stretch;
  min-height: 2.5rem;
  border-radius: var(--radius-pill);
}

.leg__body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.leg__route {
  font-size: var(--text-base);
  color: var(--color-heading);
}

.leg__meta {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.leg__link {
  align-self: flex-start;
  margin-top: 2px;
}

.leg-transfer {
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
  background: var(--tone-sky);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

@media (min-width: 640px) {
  .itinerary {
    padding: var(--space-5);
  }
}
</style>
