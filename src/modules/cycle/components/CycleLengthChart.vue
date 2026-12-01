<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  intervals: number[]
  average: number
}>()

interface ChartBar {
  value: number
  percent: number
  label: string
}

const maxValue = computed(() => {
  const values = [...props.intervals, props.average]
  return Math.max(1, ...values)
})

const bars = computed<ChartBar[]>(() =>
  props.intervals.map((value, index) => ({
    value,
    percent: Math.max(8, Math.round((value / maxValue.value) * 100)),
    label: `Siklus ${index + 1}`
  }))
)

const averagePercent = computed(() => Math.round((props.average / maxValue.value) * 100))

const summary = computed(() => {
  if (props.intervals.length === 0) return 'Belum ada data panjang siklus.'
  const values = props.intervals.map((value, index) => `${index + 1}: ${value} hari`).join(', ')
  return `Panjang siklus terakhir dalam hari, ${values}. Rata-rata ${props.average} hari.`
})
</script>

<template>
  <figure class="cycle-chart">
    <figcaption class="cycle-chart__caption">
      <h3>Panjang siklus terakhir</h3>
      <p>Garis putus-putus menandai rata-rata {{ average }} hari.</p>
    </figcaption>

    <div v-if="bars.length > 0" class="cycle-chart__plot" role="img" :aria-label="summary">
      <span class="cycle-chart__average" :style="{ bottom: `${averagePercent}%` }" aria-hidden="true"></span>
      <ul class="cycle-chart__bars" aria-hidden="true">
        <li v-for="bar in bars" :key="bar.label" class="cycle-chart__col">
          <span class="cycle-chart__value">{{ bar.value }}</span>
          <span class="cycle-chart__bar" :style="{ height: `${bar.percent}%` }"></span>
          <span class="cycle-chart__label">{{ bar.label }}</span>
        </li>
      </ul>
    </div>

    <p v-else class="cycle-chart__empty">Grafik muncul setelah ada dua catatan hari pertama haid.</p>
  </figure>
</template>

<style scoped>
.cycle-chart {
  margin: 0;
  padding: var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.cycle-chart__caption h3 {
  font-size: var(--text-base);
}

.cycle-chart__caption p {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.cycle-chart__plot {
  position: relative;
  height: 9rem;
  margin-top: var(--space-5);
}

.cycle-chart__average {
  position: absolute;
  right: 0;
  left: 0;
  border-top: 2px dashed var(--color-heading);
  opacity: 0.55;
}

.cycle-chart__bars {
  display: flex;
  align-items: flex-end;
  gap: var(--space-2);
  height: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cycle-chart__col {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  min-width: 0;
  height: 100%;
}

.cycle-chart__value {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-heading);
}

.cycle-chart__bar {
  width: 100%;
  max-width: 2.75rem;
  background: var(--color-cycle);
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
}

.cycle-chart__label {
  margin-top: 2px;
  font-size: 0.6875rem;
  color: var(--color-text-muted);
  white-space: nowrap;
}

.cycle-chart__empty {
  margin-top: var(--space-4);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}
</style>
