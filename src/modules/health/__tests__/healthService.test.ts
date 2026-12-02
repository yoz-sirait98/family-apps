import { describe, expect, it } from 'vitest'
import {
  buildHealthAlerts,
  formatDueLabel,
  formatMeasurementSummary,
  getActiveMedications,
  getAgeLabel,
  getDueStatus,
  getLatestMeasurement,
  getMedicationStatus,
  getUpcomingFollowUps,
  getUpcomingVaccinations,
  validateMeasurementInput,
  validateMedicationInput,
  validateVaccinationInput,
  validateVisitInput
} from '../services/healthService'
import type {
  HealthMeasurement,
  HealthMedication,
  HealthVaccination,
  HealthVisit
} from '@/modules/health/types/health'

function makeVaccination(overrides: Partial<HealthVaccination>): HealthVaccination {
  return {
    id: 'vacc-1',
    familyId: 'fam-1',
    memberId: 'member-1',
    vaccineName: 'Campak',
    doseLabel: 'Dosis 1',
    administeredOn: '2026-01-10',
    nextDueOn: null,
    place: null,
    notes: null,
    createdAt: '2026-01-10T00:00:00Z',
    updatedAt: '2026-01-10T00:00:00Z',
    ...overrides
  }
}

function makeMedication(overrides: Partial<HealthMedication>): HealthMedication {
  return {
    id: 'med-1',
    familyId: 'fam-1',
    memberId: 'member-1',
    name: 'Paracetamol',
    dose: '500 mg',
    frequency: '2x sehari',
    purpose: 'demam',
    startedOn: '2026-11-20',
    endedOn: null,
    isActive: true,
    notes: null,
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
    ...overrides
  }
}

function makeMeasurement(overrides: Partial<HealthMeasurement>): HealthMeasurement {
  return {
    id: 'measure-1',
    familyId: 'fam-1',
    memberId: 'member-1',
    measuredOn: '2026-11-01',
    weightKg: 60.5,
    heightCm: 165,
    systolic: 120,
    diastolic: 80,
    temperatureC: 36.5,
    notes: null,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
    ...overrides
  }
}

function makeVisit(overrides: Partial<HealthVisit>): HealthVisit {
  return {
    id: 'visit-1',
    familyId: 'fam-1',
    memberId: 'member-1',
    visitedOn: '2026-11-10',
    place: 'Puskesmas',
    doctorName: 'dr. Sari',
    reason: 'demam',
    diagnosis: 'infeksi virus',
    followUpOn: null,
    notes: null,
    createdAt: '2026-11-10T00:00:00Z',
    updatedAt: '2026-11-10T00:00:00Z',
    ...overrides
  }
}

const TODAY = '2026-12-01'

describe('status jadwal kesehatan', () => {
  it('menentukan terlambat, segera, terjadwal, dan tanpa jadwal', () => {
    expect(getDueStatus(null, TODAY)).toBe('none')
    expect(getDueStatus('2026-11-30', TODAY)).toBe('overdue')
    expect(getDueStatus('2026-12-01', TODAY)).toBe('soon')
    expect(getDueStatus('2026-12-31', TODAY)).toBe('soon')
    expect(getDueStatus('2027-01-01', TODAY)).toBe('scheduled')
    expect(getDueStatus('bukan-tanggal', TODAY)).toBe('none')
  })

  it('memberi label hari yang mudah dibaca', () => {
    expect(formatDueLabel(null, TODAY)).toBe('Tanpa jadwal')
    expect(formatDueLabel('2026-12-01', TODAY)).toBe('Hari ini')
    expect(formatDueLabel('2026-12-02', TODAY)).toBe('Besok')
    expect(formatDueLabel('2026-12-06', TODAY)).toBe('5 hari lagi')
    expect(formatDueLabel('2026-11-28', TODAY)).toBe('Terlambat 3 hari')
  })
})

describe('status obat', () => {
  it('membedakan sedang diminum, belum mulai, selesai, dan dihentikan', () => {
    expect(getMedicationStatus(makeMedication({}), TODAY)).toBe('active')
    expect(getMedicationStatus(makeMedication({ startedOn: '2026-12-05' }), TODAY)).toBe('scheduled')
    expect(getMedicationStatus(makeMedication({ endedOn: '2026-11-30' }), TODAY)).toBe('ended')
    expect(getMedicationStatus(makeMedication({ isActive: false }), TODAY)).toBe('stopped')
  })

  it('menyaring hanya obat yang sedang diminum', () => {
    const active = getActiveMedications(
      [
        makeMedication({ id: 'a' }),
        makeMedication({ id: 'b', endedOn: '2026-11-30' }),
        makeMedication({ id: 'c', isActive: false })
      ],
      TODAY
    )
    expect(active.map((medication) => medication.id)).toEqual(['a'])
  })
})

describe('pengukuran dan usia', () => {
  it('mengambil pengukuran terbaru dan memakai waktu pembuatan saat tanggal sama', () => {
    const latest = getLatestMeasurement([
      makeMeasurement({ id: 'old', measuredOn: '2026-10-01' }),
      makeMeasurement({
        id: 'new',
        measuredOn: '2026-11-01',
        createdAt: '2026-11-02T00:00:00Z'
      }),
      makeMeasurement({
        id: 'same-day-older',
        measuredOn: '2026-11-01',
        createdAt: '2026-11-01T00:00:00Z'
      })
    ])
    expect(latest?.id).toBe('new')
    expect(getLatestMeasurement([])).toBeNull()
  })

  it('merangkum angka pengukuran dengan koma desimal', () => {
    expect(formatMeasurementSummary(makeMeasurement({}))).toBe(
      '60,5 kg · 165 cm · 120/80 mmHg · 36,5 °C'
    )
    expect(
      formatMeasurementSummary(
        makeMeasurement({
          weightKg: null,
          heightCm: null,
          systolic: null,
          diastolic: null,
          temperatureC: null
        })
      )
    ).toBe('Belum ada angka tercatat')
  })

  it('menghitung usia dalam tahun dan bulan', () => {
    expect(getAgeLabel('1990-05-10', TODAY)).toBe('36 tahun 6 bulan')
    expect(getAgeLabel('2026-01-15', TODAY)).toBe('10 bulan')
    expect(getAgeLabel('2020-12-01', TODAY)).toBe('6 tahun')
    expect(getAgeLabel(null, TODAY)).toBeNull()
    expect(getAgeLabel('2027-01-01', TODAY)).toBeNull()
  })
})

describe('jadwal terdekat dan pengingat', () => {
  it('menyaring imunisasi yang jatuh tempo dalam 60 hari', () => {
    const upcoming = getUpcomingVaccinations(
      [
        makeVaccination({ id: 'a', nextDueOn: '2026-12-10' }),
        makeVaccination({ id: 'b', nextDueOn: '2027-01-15' }),
        makeVaccination({ id: 'c', nextDueOn: '2027-03-01' }),
        makeVaccination({ id: 'd', nextDueOn: null })
      ],
      TODAY
    )
    expect(upcoming.map((vaccination) => vaccination.id)).toEqual(['a', 'b'])
  })

  it('menyaring kontrol lanjutan dan mengurutkan pengingat dari yang terlambat', () => {
    const upcoming = getUpcomingFollowUps(
      [
        makeVisit({ id: 'a', followUpOn: '2026-12-20' }),
        makeVisit({ id: 'b', followUpOn: '2027-02-01' })
      ],
      TODAY
    )
    expect(upcoming.map((visit) => visit.id)).toEqual(['a'])

    const alerts = buildHealthAlerts(
      [
        makeVaccination({ id: 'v1', vaccineName: 'Influenza', nextDueOn: '2026-11-25' }),
        makeVaccination({ id: 'v2', vaccineName: 'HPV', nextDueOn: '2026-12-15' })
      ],
      [makeVisit({ id: 'x', followUpOn: '2026-11-29' })],
      TODAY
    )

    expect(alerts.map((alert) => alert.severity)).toEqual(['overdue', 'overdue', 'soon'])
    expect(alerts[0]?.title).toBe('Influenza (Dosis 1)')
    expect(alerts[2]?.kind).toBe('vaccination')
    expect(alerts[1]?.route).toBe('/health/visits')
  })
})

describe('validasi input kesehatan', () => {
  it('mewajibkan nama vaksin dan minimal satu tanggal', () => {
    expect(
      validateVaccinationInput(
        {
          vaccineName: '',
          doseLabel: null,
          administeredOn: null,
          nextDueOn: null,
          place: null,
          notes: null
        },
        TODAY
      )
    ).toBe('Nama vaksin wajib diisi.')

    expect(
      validateVaccinationInput(
        {
          vaccineName: 'Campak',
          doseLabel: null,
          administeredOn: null,
          nextDueOn: null,
          place: null,
          notes: null
        },
        TODAY
      )
    ).toBe('Isi minimal tanggal pemberian atau tanggal jadwal berikutnya.')
  })

  it('menolak tanggal pemberian di masa depan dan jadwal sebelum pemberian', () => {
    const base = {
      vaccineName: 'Campak',
      doseLabel: null,
      place: null,
      notes: null
    }
    expect(
      validateVaccinationInput({ ...base, administeredOn: '2026-12-05', nextDueOn: null }, TODAY)
    ).toBe('Tanggal pemberian tidak boleh di masa mendatang.')
    expect(
      validateVaccinationInput(
        { ...base, administeredOn: '2026-11-01', nextDueOn: '2026-10-01' },
        TODAY
      )
    ).toBe('Jadwal berikutnya tidak boleh sebelum tanggal pemberian.')
  })

  it('menolak urutan tanggal obat yang salah', () => {
    expect(
      validateMedicationInput({
        name: 'Obat',
        dose: null,
        frequency: null,
        purpose: null,
        startedOn: '2026-11-10',
        endedOn: '2026-11-01',
        isActive: true,
        notes: null
      })
    ).toBe('Tanggal selesai tidak boleh sebelum tanggal mulai.')
  })

  it('mewajibkan minimal satu angka dan menolak angka di luar rentang', () => {
    const empty = {
      measuredOn: TODAY,
      weightKg: null,
      heightCm: null,
      systolic: null,
      diastolic: null,
      temperatureC: null,
      notes: null
    }
    expect(validateMeasurementInput(empty, TODAY)).toBe('Isi minimal satu angka pengukuran.')
    expect(validateMeasurementInput({ ...empty, weightKg: 900 }, TODAY)).toBe(
      'Berat badan di luar rentang wajar.'
    )
    expect(validateMeasurementInput({ ...empty, systolic: 120 }, TODAY)).toBe(
      'Isi tekanan sistolik dan diastolik sekaligus, atau kosongkan keduanya.'
    )
    expect(validateMeasurementInput({ ...empty, systolic: 120, diastolic: 80 }, TODAY)).toBeNull()
    expect(validateMeasurementInput({ ...empty, temperatureC: 36.5 }, TODAY)).toBeNull()
  })

  it('menolak kunjungan di masa depan dan kontrol sebelum kunjungan', () => {
    const base = {
      visitedOn: TODAY,
      place: null,
      doctorName: null,
      reason: null,
      diagnosis: null,
      notes: null
    }
    expect(validateVisitInput({ ...base, visitedOn: '2026-12-10', followUpOn: null }, TODAY)).toBe(
      'Tanggal kunjungan tidak boleh di masa mendatang.'
    )
    expect(
      validateVisitInput({ ...base, visitedOn: '2026-11-10', followUpOn: '2026-11-01' }, TODAY)
    ).toBe('Kontrol lanjutan tidak boleh sebelum tanggal kunjungan.')
    expect(
      validateVisitInput({ ...base, visitedOn: '2026-11-10', followUpOn: '2026-12-10' }, TODAY)
    ).toBeNull()
  })
})
