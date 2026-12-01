import { describe, expect, it } from 'vitest'
import {
  addDays,
  buildMonthGrid,
  describeCycleLengthDelta,
  describeDaysUntil,
  diffDays,
  findOverlappingPeriod,
  formatDateRange,
  formatFullDate,
  formatMediumDate,
  getCycleIntervals,
  getCycleProgressPercent,
  getCycleStats,
  getDayFlags,
  getPeriodDurationDays,
  getPhaseOption,
  getSymptomFrequency,
  isValidIsoDate,
  parseIsoDate,
  predictCycle,
  shiftMonth,
  validatePeriodRange
} from '../services/cycleService'
import type { CycleDayLog, CyclePeriod } from '@/modules/cycle/types/cycle'

function makePeriod(overrides: Partial<CyclePeriod>): CyclePeriod {
  return {
    id: 'period-1',
    familyId: 'fam-1',
    memberId: 'member-1',
    startedOn: '2026-10-01',
    endedOn: '2026-10-05',
    notes: null,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    ...overrides
  }
}

function makeLog(overrides: Partial<CycleDayLog>): CycleDayLog {
  return {
    id: 'log-1',
    familyId: 'fam-1',
    memberId: 'member-1',
    logDate: '2026-11-27',
    flow: null,
    painLevel: null,
    mood: null,
    notes: null,
    symptoms: [],
    createdAt: '2026-11-27T00:00:00Z',
    updatedAt: '2026-11-27T00:00:00Z',
    ...overrides
  }
}

const SETTINGS = { cycleLengthDays: 28, periodLengthDays: 5 }

describe('aritmetika tanggal siklus', () => {
  it('menolak tanggal kalender yang tidak ada', () => {
    expect(parseIsoDate('2026-02-30')).toBeNull()
    expect(isValidIsoDate('2026-02-30')).toBe(false)
    expect(isValidIsoDate('2026-02-28')).toBe(true)
    expect(isValidIsoDate('01-02-2026')).toBe(false)
  })

  it('menambah dan mengurangi hari melewati batas bulan serta tahun', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29')
    expect(diffDays('2026-11-26', '2026-12-05')).toBe(9)
  })
})

describe('statistik siklus', () => {
  it('membuang interval yang tidak wajar dan menghitung rata-rata dari catatan nyata', () => {
    const periods = [
      makePeriod({ id: 'a', startedOn: '2026-10-01', endedOn: '2026-10-05' }),
      makePeriod({ id: 'b', startedOn: '2026-10-02', endedOn: null }),
      makePeriod({ id: 'c', startedOn: '2026-10-29', endedOn: '2026-11-02' }),
      makePeriod({ id: 'd', startedOn: '2026-11-26', endedOn: '2026-11-30' })
    ]

    const intervals = getCycleIntervals(periods)
    expect(intervals).toEqual([27, 28])

    const stats = getCycleStats(periods, SETTINGS)
    expect(stats.averageCycleLength).toBe(28)
    expect(stats.averagePeriodLength).toBe(5)
    expect(stats.shortestCycle).toBe(27)
    expect(stats.longestCycle).toBe(28)
    expect(stats.variationDays).toBe(1)
    expect(stats.isIrregular).toBe(false)
    expect(stats.completedPeriodCount).toBe(3)
    expect(stats.loggedCycleCount).toBe(4)
  })

  it('memakai nilai pengaturan saat riwayat masih kosong', () => {
    const stats = getCycleStats([], SETTINGS)
    expect(stats.averageCycleLength).toBe(28)
    expect(stats.averagePeriodLength).toBe(5)
    expect(stats.intervals).toEqual([])
    expect(stats.variationDays).toBeNull()
    expect(stats.isIrregular).toBe(false)
  })

  it('menghitung durasi haid inklusif dan null saat belum ditutup', () => {
    expect(getPeriodDurationDays({ startedOn: '2026-11-26', endedOn: '2026-11-30' })).toBe(5)
    expect(getPeriodDurationDays({ startedOn: '2026-11-26', endedOn: null })).toBeNull()
  })
})

describe('perkiraan siklus', () => {
  const periods = [
    makePeriod({ id: 'a', startedOn: '2026-10-01', endedOn: '2026-10-05' }),
    makePeriod({ id: 'b', startedOn: '2026-10-29', endedOn: '2026-11-02' }),
    makePeriod({ id: 'c', startedOn: '2026-11-26', endedOn: '2026-11-30' })
  ]

  it('mengembalikan status tanpa data saat belum ada catatan', () => {
    const prediction = predictCycle([], SETTINGS, '2026-12-05')
    expect(prediction.hasData).toBe(false)
    expect(prediction.cycleDay).toBeNull()
    expect(prediction.nextPeriodStart).toBeNull()
    expect(prediction.windows).toEqual([])
    expect(prediction.phase).toBe('follicular')
  })

  it('memperkirakan haid berikutnya, masa subur, dan hari siklus saat ini', () => {
    const prediction = predictCycle(periods, SETTINGS, '2026-12-05')

    expect(prediction.hasData).toBe(true)
    expect(prediction.cycleDay).toBe(10)
    expect(prediction.averageCycleLength).toBe(28)
    expect(prediction.averagePeriodLength).toBe(5)
    expect(prediction.nextPeriodStart).toBe('2026-12-24')
    expect(prediction.nextPeriodEnd).toBe('2026-12-28')
    expect(prediction.daysUntilNextPeriod).toBe(19)
    expect(prediction.isLate).toBe(false)
    expect(prediction.isStale).toBe(false)
    expect(prediction.confidenceDays).toBe(3)
    expect(prediction.phase).toBe('fertile')
    expect(prediction.activePeriod).toBeNull()
  })

  it('menempatkan ovulasi tiap siklus 14 hari sebelum haid berikutnya', () => {
    const prediction = predictCycle(periods, SETTINGS, '2026-12-05')
    expect(prediction.windows).toHaveLength(4)
    expect(prediction.windows[0]?.ovulationDate).toBe('2026-12-10')
    expect(prediction.windows[0]?.fertileStart).toBe('2026-12-05')
    expect(prediction.windows[0]?.fertileEnd).toBe('2026-12-11')
    expect(prediction.windows[1]?.periodStart).toBe('2026-12-24')
    expect(prediction.windows[1]?.ovulationDate).toBe('2027-01-07')
  })

  it('menandai keterlambatan tanpa menggeser perkiraan diam-diam', () => {
    const prediction = predictCycle(periods, SETTINGS, '2026-12-28')
    expect(prediction.isLate).toBe(true)
    expect(prediction.lateDays).toBe(4)
    expect(prediction.phase).toBe('luteal')
    expect(prediction.nextPeriodStart).toBe('2026-12-24')
  })

  it('menandai catatan yang sudah terlalu lama', () => {
    const prediction = predictCycle(periods, SETTINGS, '2027-02-01')
    expect(prediction.isStale).toBe(true)
    expect(prediction.cycleDay).toBe(68)
  })

  it('mengenali periode yang sedang berlangsung dan yang belum ditutup', () => {
    const active = predictCycle(
      [makePeriod({ id: 'x', startedOn: '2026-12-03', endedOn: null })],
      SETTINGS,
      '2026-12-05'
    )
    expect(active.activePeriod?.id).toBe('x')
    expect(active.phase).toBe('menstrual')
    expect(active.hasOverdueOpenPeriod).toBe(false)

    const overdue = predictCycle(
      [makePeriod({ id: 'y', startedOn: '2026-11-20', endedOn: null })],
      SETTINGS,
      '2026-12-05'
    )
    expect(overdue.activePeriod).toBeNull()
    expect(overdue.hasOverdueOpenPeriod).toBe(true)
  })

  it('memberi rentang keyakinan lebih lebar saat siklus bervariasi', () => {
    const irregularPeriods = [
      makePeriod({ id: 'a', startedOn: '2026-09-01', endedOn: '2026-09-05' }),
      makePeriod({ id: 'b', startedOn: '2026-09-27', endedOn: '2026-10-01' }),
      makePeriod({ id: 'c', startedOn: '2026-10-24', endedOn: '2026-10-28' }),
      makePeriod({ id: 'd', startedOn: '2026-11-29', endedOn: '2026-12-03' })
    ]

    const prediction = predictCycle(irregularPeriods, SETTINGS, '2026-12-05')
    expect(prediction.stats.intervals).toEqual([26, 27, 36])
    expect(prediction.isIrregular).toBe(true)
    expect(prediction.confidenceDays).toBe(5)
    expect(prediction.averageCycleLength).toBe(30)
  })
})

describe('kalender bulanan', () => {
  const periods = [
    makePeriod({ id: 'a', startedOn: '2026-10-01', endedOn: '2026-10-05' }),
    makePeriod({ id: 'b', startedOn: '2026-10-29', endedOn: '2026-11-02' }),
    makePeriod({ id: 'c', startedOn: '2026-11-26', endedOn: '2026-11-30' })
  ]
  const prediction = predictCycle(periods, SETTINGS, '2026-12-05')
  const logs = [makeLog({ id: 'log-1', logDate: '2026-12-05', symptoms: ['cramps'] })]

  it('menyusun sel bulan Desember 2026 mulai hari Selasa', () => {
    const grid = buildMonthGrid(2026, 11, periods, prediction, logs, '2026-12-05')
    expect(grid.label).toBe('Desember 2026')
    expect(grid.leadingBlanks).toBe(1)
    expect(grid.cells).toHaveLength(31)
    expect(grid.cells[0]?.iso).toBe('2026-12-01')
  })

  it('menandai hari haid tercatat, perkiraan haid, masa subur, dan catatan gejala', () => {
    const loggedDay = getDayFlags('2026-11-27', periods, prediction, logs, '2026-12-05')
    expect(loggedDay.inLoggedPeriod).toBe(true)
    expect(loggedDay.isPredictedPeriod).toBe(false)

    const predictedDay = getDayFlags('2026-12-25', periods, prediction, logs, '2026-12-05')
    expect(predictedDay.isPredictedPeriod).toBe(true)
    expect(predictedDay.inLoggedPeriod).toBe(false)

    const today = getDayFlags('2026-12-05', periods, prediction, logs, '2026-12-05')
    expect(today.isToday).toBe(true)
    expect(today.isFertile).toBe(true)
    expect(today.hasLog).toBe(true)

    const ovulation = getDayFlags('2026-12-10', periods, prediction, logs, '2026-12-05')
    expect(ovulation.isOvulation).toBe(true)
    expect(ovulation.isFertile).toBe(true)
  })
})

describe('format tampilan bahasa Indonesia', () => {
  it('memformat tanggal dan rentang tanggal', () => {
    expect(formatFullDate('2026-12-01')).toBe('Selasa, 1 Desember 2026')
    expect(formatMediumDate('2026-12-24')).toBe('24 Des 2026')
    expect(formatDateRange('2026-11-26', '2026-11-30')).toBe('26-30 November 2026')
    expect(formatDateRange('2026-11-28', '2026-12-02')).toBe('28 Nov 2026 - 2 Des 2026')
  })

  it('memilih kata yang tepat untuk hitungan hari dan selisih siklus', () => {
    expect(describeDaysUntil(0)).toBe('Hari ini')
    expect(describeDaysUntil(1)).toBe('Besok')
    expect(describeDaysUntil(19)).toBe('19 hari lagi')
    expect(describeDaysUntil(-4)).toBe('Terlambat 4 hari')
    expect(describeDaysUntil(null)).toBe('Belum bisa diperkirakan')

    expect(describeCycleLengthDelta(29, 28)).toBe('1 hari lebih panjang')
    expect(describeCycleLengthDelta(27, 28)).toBe('1 hari lebih pendek')
    expect(describeCycleLengthDelta(28, 28)).toBe('Sama dengan siklus sebelumnya')
    expect(describeCycleLengthDelta(null, 28)).toBeNull()
  })

  it('menjaga persentase kemajuan tetap di rentang 0-100', () => {
    expect(getCycleProgressPercent(14, 28)).toBe(50)
    expect(getCycleProgressPercent(40, 28)).toBe(100)
    expect(getCycleProgressPercent(null, 28)).toBe(0)
  })

  it('menggeser bulan melewati batas tahun', () => {
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, monthIndex: 11 })
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, monthIndex: 0 })
  })

  it('menyediakan label fase yang selalu terisi', () => {
    expect(getPhaseOption('menstrual').label).toBe('Haid')
    expect(getPhaseOption('fertile').label).toBe('Masa subur (perkiraan)')
  })
})

describe('validasi catatan haid', () => {
  it('menolak tanggal selesai sebelum tanggal mulai', () => {
    expect(validatePeriodRange('2026-12-01', '2026-11-30')).toBe(
      'Tanggal selesai tidak boleh sebelum tanggal mulai.'
    )
    expect(validatePeriodRange('2026-12-01', null)).toBeNull()
  })

  it('menemukan rentang yang bertumpuk dan mengabaikan catatan yang sedang diubah', () => {
    const periods = [
      makePeriod({ id: 'a', startedOn: '2026-11-26', endedOn: '2026-11-30' }),
      makePeriod({ id: 'b', startedOn: '2026-12-20', endedOn: null })
    ]

    expect(
      findOverlappingPeriod(periods, { startedOn: '2026-11-29', endedOn: null })?.id
    ).toBe('a')
    expect(
      findOverlappingPeriod(periods, { startedOn: '2026-11-29', endedOn: null }, 'a')
    ).toBeNull()
    expect(
      findOverlappingPeriod(periods, { startedOn: '2026-12-01', endedOn: '2026-12-04' })
    ).toBeNull()
  })
})

describe('agregasi gejala', () => {
  it('menghitung kemunculan gejala dan mengurutkan yang paling sering', () => {
    const logs = [
      makeLog({ id: '1', symptoms: ['cramps', 'headache'] }),
      makeLog({ id: '2', symptoms: ['cramps'] }),
      makeLog({ id: '3', symptoms: ['fatigue'] })
    ]

    const frequency = getSymptomFrequency(logs)
    expect(frequency[0]).toEqual({ symptom: 'cramps', label: 'Kram perut', count: 2 })
    expect(frequency.map((item) => item.count)).toEqual([2, 1, 1])
  })
})
