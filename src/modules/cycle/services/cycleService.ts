import {
  CYCLE_PHASES,
  CYCLE_SYMPTOM_LABELS,
  DEFAULT_CYCLE_LENGTH_DAYS,
  DEFAULT_PERIOD_LENGTH_DAYS,
  type CycleDayLog,
  type CyclePeriod,
  type CyclePhase,
  type CyclePhaseOption,
  type CyclePrediction,
  type CycleProfileSettings,
  type CycleStats,
  type CycleSymptom,
  type CycleWindow
} from '@/modules/cycle/types/cycle'

const MS_PER_DAY = 86_400_000
const MIN_PLAUSIBLE_INTERVAL = 15
const MAX_PLAUSIBLE_INTERVAL = 90
const MAX_INTERVALS_USED = 6
/** Perkiraan ovulasi memakai asumsi fase luteal 14 hari; UI wajib menyebutnya sebagai perkiraan. */
const LUTEAL_PHASE_DAYS = 14
const FERTILE_DAYS_BEFORE = 5
const FERTILE_DAYS_AFTER = 1
const MAX_PREDICTED_WINDOWS = 3
/** Dipakai hanya untuk mendeteksi tumpang tindih saat periode lain belum ditutup. */
const OPEN_PERIOD_ASSUMED_DAYS = 15

const ID_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
] as const

const ID_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des'
] as const

const ID_WEEKDAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const

export const CYCLE_WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const

function average(values: readonly number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/** Parse tanggal kalender YYYY-MM-DD ke tengah malam UTC; null bila format atau tanggal tidak valid. */
export function parseIsoDate(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const time = Date.UTC(year, month - 1, day)
  const date = new Date(time)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return time
}

export function isValidIsoDate(iso: string): boolean {
  return parseIsoDate(iso) !== null
}

export function toIsoDate(time: number): string {
  const date = new Date(time)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Tanggal hari ini menurut jam lokal pengguna, bukan UTC, agar pergantian hari terasa benar. */
export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(iso: string, days: number): string {
  const time = parseIsoDate(iso)
  if (time === null) return iso
  return toIsoDate(time + days * MS_PER_DAY)
}

export function diffDays(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso)
  const to = parseIsoDate(toIso)
  if (from === null || to === null) return 0
  return Math.round((to - from) / MS_PER_DAY)
}

export function sortPeriodsByStart(periods: readonly CyclePeriod[]): CyclePeriod[] {
  return [...periods].sort((a, b) => a.startedOn.localeCompare(b.startedOn))
}

export function getPeriodDurationDays(period: Pick<CyclePeriod, 'startedOn' | 'endedOn'>): number | null {
  if (!period.endedOn) return null
  return diffDays(period.startedOn, period.endedOn) + 1
}

/** Selisih hari antar hari pertama haid; nilai di luar rentang wajar dibuang agar catatan keliru tidak merusak rata-rata. */
export function getCycleIntervals(periods: readonly CyclePeriod[]): number[] {
  const starts = [...new Set(periods.map((period) => period.startedOn))].sort()
  const intervals: number[] = []
  for (let index = 1; index < starts.length; index += 1) {
    const interval = diffDays(starts[index - 1]!, starts[index]!)
    if (interval >= MIN_PLAUSIBLE_INTERVAL && interval <= MAX_PLAUSIBLE_INTERVAL) {
      intervals.push(interval)
    }
  }
  return intervals
}

export function getCycleStats(
  periods: readonly CyclePeriod[],
  settings: CycleProfileSettings
): CycleStats {
  const intervals = getCycleIntervals(periods)
  const recentIntervals = intervals.slice(-MAX_INTERVALS_USED)
  const durations = periods
    .map((period) => getPeriodDurationDays(period))
    .filter((duration): duration is number => duration !== null)

  const averageCycleLength =
    recentIntervals.length > 0
      ? Math.round(average(recentIntervals))
      : settings.cycleLengthDays || DEFAULT_CYCLE_LENGTH_DAYS

  const averagePeriodLength =
    durations.length > 0
      ? Math.round(average(durations))
      : settings.periodLengthDays || DEFAULT_PERIOD_LENGTH_DAYS

  const shortestCycle = intervals.length > 0 ? Math.min(...intervals) : null
  const longestCycle = intervals.length > 0 ? Math.max(...intervals) : null
  const variationDays =
    shortestCycle !== null && longestCycle !== null ? longestCycle - shortestCycle : null

  return {
    intervals,
    averageCycleLength,
    averagePeriodLength,
    shortestCycle,
    longestCycle,
    variationDays,
    isIrregular: intervals.length >= 3 && (variationDays ?? 0) >= 8,
    completedPeriodCount: durations.length,
    loggedCycleCount: new Set(periods.map((period) => period.startedOn)).size,
    basisCount: recentIntervals.length
  }
}

function buildWindows(
  lastStart: string,
  averageCycleLength: number,
  averagePeriodLength: number
): CycleWindow[] {
  const windows: CycleWindow[] = []
  const currentOvulation = addDays(lastStart, averageCycleLength - LUTEAL_PHASE_DAYS)
  windows.push({
    periodStart: lastStart,
    periodEnd: addDays(lastStart, averagePeriodLength - 1),
    ovulationDate: currentOvulation,
    fertileStart: addDays(currentOvulation, -FERTILE_DAYS_BEFORE),
    fertileEnd: addDays(currentOvulation, FERTILE_DAYS_AFTER),
    isCurrent: true,
    isPredicted: false
  })

  for (let index = 1; index <= MAX_PREDICTED_WINDOWS; index += 1) {
    const periodStart = addDays(lastStart, averageCycleLength * index)
    // Ovulasi pada siklus ke-index jatuh 14 hari sebelum haid berikutnya,
    // yaitu (periodStart + panjang siklus) - 14, bukan periodStart - 14.
    const ovulationDate = addDays(periodStart, averageCycleLength - LUTEAL_PHASE_DAYS)
    windows.push({
      periodStart,
      periodEnd: addDays(periodStart, averagePeriodLength - 1),
      ovulationDate,
      fertileStart: addDays(ovulationDate, -FERTILE_DAYS_BEFORE),
      fertileEnd: addDays(ovulationDate, FERTILE_DAYS_AFTER),
      isCurrent: false,
      isPredicted: true
    })
  }

  return windows
}

function resolvePhase(
  cycleDay: number | null,
  averagePeriodLength: number,
  todayIso: string,
  windows: CycleWindow[],
  activePeriod: CyclePeriod | null
): CyclePhase {
  if (activePeriod) return 'menstrual'
  if (cycleDay === null) return 'follicular'
  if (cycleDay <= averagePeriodLength) return 'menstrual'

  const current = windows[0]
  if (current) {
    if (todayIso < current.fertileStart) return 'follicular'
    if (todayIso <= current.fertileEnd) return 'fertile'
  }
  return 'luteal'
}

export function predictCycle(
  periods: readonly CyclePeriod[],
  settings: CycleProfileSettings,
  todayIso: string = getTodayIso()
): CyclePrediction {
  const stats = getCycleStats(periods, settings)
  const sorted = sortPeriodsByStart(periods)
  const lastPeriod = sorted.length > 0 ? sorted[sorted.length - 1]! : null

  if (!lastPeriod) {
    return {
      hasData: false,
      lastPeriodStart: null,
      cycleDay: null,
      activePeriod: null,
      hasOverdueOpenPeriod: false,
      averageCycleLength: stats.averageCycleLength,
      averagePeriodLength: stats.averagePeriodLength,
      nextPeriodStart: null,
      nextPeriodEnd: null,
      daysUntilNextPeriod: null,
      isLate: false,
      lateDays: 0,
      isStale: false,
      phase: 'follicular',
      confidenceDays: 3,
      basisCount: 0,
      isIrregular: false,
      stats,
      windows: []
    }
  }

  const cycleDay = Math.max(1, diffDays(lastPeriod.startedOn, todayIso) + 1)
  const windows = buildWindows(
    lastPeriod.startedOn,
    stats.averageCycleLength,
    stats.averagePeriodLength
  )

  const activeCandidates = sorted.filter((period) =>
    period.startedOn <= todayIso &&
    (period.endedOn
      ? period.endedOn >= todayIso
      : diffDays(period.startedOn, todayIso) < stats.averagePeriodLength)
  )
  const activePeriod = activeCandidates.length > 0 ? activeCandidates[activeCandidates.length - 1]! : null

  const hasOverdueOpenPeriod =
    lastPeriod.endedOn === null &&
    diffDays(lastPeriod.startedOn, todayIso) >= stats.averagePeriodLength

  const nextWindow = windows[1] ?? null
  const nextPeriodStart = nextWindow?.periodStart ?? null
  const nextPeriodEnd = nextWindow?.periodEnd ?? null
  const daysUntilNextPeriod = nextPeriodStart ? diffDays(todayIso, nextPeriodStart) : null
  const isLate = daysUntilNextPeriod !== null && daysUntilNextPeriod < 0 && !activePeriod
  const lateDays = isLate && daysUntilNextPeriod !== null ? -daysUntilNextPeriod : 0

  const spread =
    stats.intervals.length >= 3
      ? Math.max(...stats.intervals.slice(-MAX_INTERVALS_USED)) -
        Math.min(...stats.intervals.slice(-MAX_INTERVALS_USED))
      : null
  const confidenceDays =
    spread === null ? 3 : Math.min(7, Math.max(1, Math.round(spread / 2)))

  return {
    hasData: true,
    lastPeriodStart: lastPeriod.startedOn,
    cycleDay,
    activePeriod,
    hasOverdueOpenPeriod,
    averageCycleLength: stats.averageCycleLength,
    averagePeriodLength: stats.averagePeriodLength,
    nextPeriodStart,
    nextPeriodEnd,
    daysUntilNextPeriod,
    isLate,
    lateDays,
    isStale: cycleDay > stats.averageCycleLength + 10,
    phase: resolvePhase(cycleDay, stats.averagePeriodLength, todayIso, windows, activePeriod),
    confidenceDays,
    basisCount: stats.basisCount,
    isIrregular: stats.isIrregular,
    stats,
    windows
  }
}

export interface CycleDayFlags {
  iso: string
  isToday: boolean
  isFuture: boolean
  inLoggedPeriod: boolean
  isPredictedPeriod: boolean
  isFertile: boolean
  isOvulation: boolean
  hasLog: boolean
}

export function getDayFlags(
  dateIso: string,
  periods: readonly CyclePeriod[],
  prediction: CyclePrediction,
  logs: readonly CycleDayLog[],
  todayIso: string = getTodayIso()
): CycleDayFlags {
  const expectedPeriodDays = prediction.averagePeriodLength
  const inLoggedPeriod = periods.some((period) => {
    if (dateIso < period.startedOn) return false
    if (period.endedOn) return dateIso <= period.endedOn
    return dateIso <= addDays(period.startedOn, expectedPeriodDays - 1)
  })

  const isPredictedPeriod = prediction.windows.some(
    (window) => window.isPredicted && dateIso >= window.periodStart && dateIso <= window.periodEnd
  )

  return {
    iso: dateIso,
    isToday: dateIso === todayIso,
    isFuture: dateIso > todayIso,
    inLoggedPeriod,
    isPredictedPeriod,
    isFertile: prediction.windows.some(
      (window) => dateIso >= window.fertileStart && dateIso <= window.fertileEnd
    ),
    isOvulation: prediction.windows.some((window) => dateIso === window.ovulationDate),
    hasLog: logs.some((log) => log.logDate === dateIso)
  }
}

export interface CalendarCell extends CycleDayFlags {
  day: number
}

export interface MonthGrid {
  year: number
  /** 0 = Januari. */
  monthIndex: number
  label: string
  leadingBlanks: number
  cells: CalendarCell[]
}

export function buildMonthGrid(
  year: number,
  monthIndex: number,
  periods: readonly CyclePeriod[],
  prediction: CyclePrediction,
  logs: readonly CycleDayLog[],
  todayIso: string = getTodayIso()
): MonthGrid {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1))
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  const leadingBlanks = (firstDay.getUTCDay() + 6) % 7
  const cells: CalendarCell[] = []

  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = toIsoDate(Date.UTC(year, monthIndex, day))
    cells.push({ day, ...getDayFlags(iso, periods, prediction, logs, todayIso) })
  }

  return {
    year,
    monthIndex,
    label: `${ID_MONTHS[monthIndex] ?? ''} ${year}`,
    leadingBlanks,
    cells
  }
}

export function shiftMonth(
  year: number,
  monthIndex: number,
  delta: number
): { year: number; monthIndex: number } {
  const total = year * 12 + monthIndex + delta
  return { year: Math.floor(total / 12), monthIndex: ((total % 12) + 12) % 12 }
}

export function formatFullDate(iso: string): string {
  const time = parseIsoDate(iso)
  if (time === null) return iso
  const date = new Date(time)
  const weekday = ID_WEEKDAYS[(date.getUTCDay() + 6) % 7]
  return `${weekday}, ${date.getUTCDate()} ${ID_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

export function formatMediumDate(iso: string): string {
  const time = parseIsoDate(iso)
  if (time === null) return iso
  const date = new Date(time)
  return `${date.getUTCDate()} ${ID_MONTHS_SHORT[date.getUTCMonth()]} ${date.getUTCFullYear()}`
}

export function formatDateRange(startIso: string, endIso: string): string {
  const start = parseIsoDate(startIso)
  const end = parseIsoDate(endIso)
  if (start === null || end === null) return `${startIso} - ${endIso}`
  const startDate = new Date(start)
  const endDate = new Date(end)

  if (
    startDate.getUTCFullYear() === endDate.getUTCFullYear() &&
    startDate.getUTCMonth() === endDate.getUTCMonth()
  ) {
    return `${startDate.getUTCDate()}-${endDate.getUTCDate()} ${ID_MONTHS[startDate.getUTCMonth()]} ${startDate.getUTCFullYear()}`
  }

  return `${formatMediumDate(startIso)} - ${formatMediumDate(endIso)}`
}

export function describeDaysUntil(days: number | null): string {
  if (days === null) return 'Belum bisa diperkirakan'
  if (days === 0) return 'Hari ini'
  if (days === 1) return 'Besok'
  if (days > 1) return `${days} hari lagi`
  return `Terlambat ${Math.abs(days)} hari`
}

export function describeCycleLengthDelta(current: number | null, previous: number | null): string | null {
  if (current === null || previous === null) return null
  const delta = current - previous
  if (delta === 0) return 'Sama dengan siklus sebelumnya'
  return delta > 0 ? `${delta} hari lebih panjang` : `${Math.abs(delta)} hari lebih pendek`
}

export function getPhaseOption(phase: CyclePhase): CyclePhaseOption {
  return CYCLE_PHASES.find((option) => option.value === phase) ?? CYCLE_PHASES[1]!
}

export function getCycleProgressPercent(cycleDay: number | null, averageCycleLength: number): number {
  if (cycleDay === null || averageCycleLength <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((cycleDay / averageCycleLength) * 100)))
}

export interface SymptomFrequency {
  symptom: CycleSymptom
  label: string
  count: number
}

export function getSymptomFrequency(logs: readonly CycleDayLog[]): SymptomFrequency[] {
  const counts = new Map<CycleSymptom, number>()
  for (const log of logs) {
    for (const symptom of log.symptoms) {
      counts.set(symptom, (counts.get(symptom) ?? 0) + 1)
    }
  }

  return [...counts.entries()]
    .map(([symptom, count]) => ({ symptom, label: CYCLE_SYMPTOM_LABELS[symptom], count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'id'))
}

/** Validasi rentang tanggal satu periode; mengembalikan pesan siap tampil atau null bila valid. */
export function validatePeriodRange(startedOn: string, endedOn: string | null): string | null {
  if (!isValidIsoDate(startedOn)) return 'Tanggal mulai haid tidak valid.'
  if (endedOn !== null && endedOn !== '') {
    if (!isValidIsoDate(endedOn)) return 'Tanggal selesai haid tidak valid.'
    if (endedOn < startedOn) return 'Tanggal selesai tidak boleh sebelum tanggal mulai.'
  }
  return null
}

export function findOverlappingPeriod(
  periods: readonly CyclePeriod[],
  candidate: Pick<CyclePeriod, 'startedOn' | 'endedOn'>,
  excludeId?: string | null
): CyclePeriod | null {
  if (!isValidIsoDate(candidate.startedOn)) return null
  const candidateEnd = candidate.endedOn || addDays(candidate.startedOn, OPEN_PERIOD_ASSUMED_DAYS)

  for (const period of periods) {
    if (excludeId && period.id === excludeId) continue
    const otherEnd = period.endedOn || addDays(period.startedOn, OPEN_PERIOD_ASSUMED_DAYS)
    if (candidate.startedOn <= otherEnd && candidateEnd >= period.startedOn) {
      return period
    }
  }

  return null
}

export function getDaysSinceLastLog(logs: readonly CycleDayLog[], todayIso: string): number | null {
  const dates = logs.map((log) => log.logDate).sort()
  const last = dates.length > 0 ? dates[dates.length - 1]! : null
  return last ? diffDays(last, todayIso) : null
}
