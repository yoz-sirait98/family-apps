<script setup lang="ts">
import {
  CYCLE_WEEKDAY_HEADERS,
  formatFullDate,
  type CalendarCell,
  type MonthGrid
} from '@/modules/cycle/services/cycleService'

const props = defineProps<{
  grid: MonthGrid
  selectedIso: string | null
}>()

const emit = defineEmits<{ select: [iso: string] }>()

function cellClasses(cell: CalendarCell): Record<string, boolean> {
  return {
    'is-fertile': cell.isFertile,
    'is-predicted': cell.isPredictedPeriod,
    'is-period': cell.inLoggedPeriod,
    'is-ovulation': cell.isOvulation,
    'is-today': cell.isToday,
    'is-selected': props.selectedIso === cell.iso
  }
}

function cellLabel(cell: CalendarCell): string {
  const parts: string[] = [formatFullDate(cell.iso)]
  if (cell.isToday) parts.push('hari ini')
  if (cell.inLoggedPeriod) parts.push('hari haid tercatat')
  else if (cell.isPredictedPeriod) parts.push('perkiraan hari haid')
  if (cell.isFertile) parts.push('perkiraan masa subur')
  if (cell.isOvulation) parts.push('perkiraan ovulasi')
  if (cell.hasLog) parts.push('ada catatan gejala')
  return parts.join(', ')
}
</script>

<template>
  <div class="calendar-scroll">
    <div class="calendar" role="group" :aria-label="`Kalender ${grid.label}`">
      <div class="calendar-head" aria-hidden="true">
        <span v-for="header in CYCLE_WEEKDAY_HEADERS" :key="header" class="calendar-head__cell">
          {{ header }}
        </span>
      </div>

      <div class="calendar-grid">
        <span v-for="blank in grid.leadingBlanks" :key="`blank-${blank}`" class="calendar-blank" aria-hidden="true"></span>

        <button
          v-for="cell in grid.cells"
          :key="cell.iso"
          type="button"
          class="calendar-day"
          :class="cellClasses(cell)"
          :aria-label="cellLabel(cell)"
          :aria-pressed="selectedIso === cell.iso ? 'true' : 'false'"
          @click="emit('select', cell.iso)"
        >
          <span class="calendar-day__number">{{ cell.day }}</span>
          <span class="calendar-day__markers" aria-hidden="true">
            <span v-if="cell.isOvulation" class="marker marker--ovulation"></span>
            <span v-if="cell.hasLog" class="marker marker--log"></span>
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.calendar-scroll {
  overflow-x: auto;
}

.calendar {
  /* Lebar minimum 20rem (7 x 44px + jarak) menjaga target sentuh penuh;
     pada layar sempit yang belum cukup, kalender digulir mendatar di dalam kartu. */
  min-width: 20rem;
}

.calendar-head {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 2px;
  margin-bottom: var(--space-1);
}

.calendar-head__cell {
  padding-block: var(--space-1);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-text-muted);
  text-align: center;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 2px;
}

.calendar-blank {
  display: block;
}

.calendar-day {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-height: var(--touch-target);
  padding: 2px;
  font-family: var(--font-body);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-text);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  transition: background-color var(--duration-fast), border-color var(--duration-fast);
}

.calendar-day:hover {
  border-color: var(--color-primary-strong);
  background: var(--color-surface-muted);
}

/* Masa subur memakai hijau lembut agar berbeda dari penanda haid yang rose. */
.calendar-day.is-fertile {
  background: var(--color-primary-soft);
  color: var(--color-heading);
}

/* Perkiraan haid dibedakan lewat garis putus-putus, bukan warna saja. */
.calendar-day.is-predicted {
  background: var(--color-cycle-soft);
  color: var(--color-cycle-strong);
  border-color: var(--color-cycle);
  border-style: dashed;
}

/* Haid tercatat tampil paling tegas karena ini data nyata, bukan perkiraan. */
.calendar-day.is-period {
  background: var(--color-cycle);
  color: var(--color-on-cycle);
  border-color: var(--color-cycle-strong);
  border-style: solid;
}

.calendar-day.is-period:hover {
  background: var(--color-cycle-strong);
}

.calendar-day.is-today {
  border-width: 2px;
  border-color: var(--color-heading);
}

.calendar-day.is-selected {
  outline: 3px solid var(--color-focus);
  outline-offset: 1px;
}

.calendar-day__number {
  line-height: 1.1;
}

.calendar-day__markers {
  display: flex;
  gap: 2px;
  min-height: 5px;
}

.marker {
  display: block;
  width: 5px;
  height: 5px;
  border-radius: var(--radius-pill);
}

.marker--ovulation {
  background: transparent;
  border: 1.5px solid var(--color-primary-strong);
}

.marker--log {
  background: var(--color-text-muted);
}

.calendar-day.is-period .marker--log {
  background: var(--color-on-cycle);
}

.calendar-day.is-period .marker--ovulation {
  border-color: var(--color-on-cycle);
}
</style>
