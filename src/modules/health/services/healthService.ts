import {
  HEALTH_MEASUREMENT_RANGES,
  HEALTH_SOON_DAYS,
  type HealthAlert,
  type HealthDueStatus,
  type HealthMeasurement,
  type HealthMeasurementInput,
  type HealthMedication,
  type HealthMedicationInput,
  type HealthVaccination,
  type HealthVaccinationInput,
  type HealthVisit,
  type HealthVisitInput
} from '@/modules/health/types/health'
import {
  addDays,
  diffDays,
  formatMediumDate,
  getTodayIso,
  isValidIsoDate,
  parseIsoDate
} from '@/utils/date'

export type MedicationStatus = 'active' | 'scheduled' | 'ended' | 'stopped'

export const MEDICATION_STATUS_LABELS: Record<MedicationStatus, string> = {
  active: 'Sedang diminum',
  scheduled: 'Belum mulai',
  ended: 'Selesai',
  stopped: 'Dihentikan'
}

export function getDueStatus(
  dateIso: string | null,
  todayIso: string = getTodayIso(),
  soonDays: number = HEALTH_SOON_DAYS
): HealthDueStatus {
  if (!dateIso || !isValidIsoDate(dateIso)) return 'none'
  const days = diffDays(todayIso, dateIso)
  if (days < 0) return 'overdue'
  if (days <= soonDays) return 'soon'
  return 'scheduled'
}

export function formatDueLabel(dateIso: string | null, todayIso: string = getTodayIso()): string {
  if (!dateIso || !isValidIsoDate(dateIso)) return 'Tanpa jadwal'
  const days = diffDays(todayIso, dateIso)
  if (days === 0) return 'Hari ini'
  if (days === 1) return 'Besok'
  if (days > 1) return `${days} hari lagi`
  return `Terlambat ${Math.abs(days)} hari`
}

export function getMedicationStatus(
  medication: Pick<HealthMedication, 'isActive' | 'startedOn' | 'endedOn'>,
  todayIso: string = getTodayIso()
): MedicationStatus {
  if (!medication.isActive) return 'stopped'
  if (medication.startedOn && medication.startedOn > todayIso) return 'scheduled'
  if (medication.endedOn && medication.endedOn < todayIso) return 'ended'
  return 'active'
}

export function getActiveMedications(
  medications: readonly HealthMedication[],
  todayIso: string = getTodayIso()
): HealthMedication[] {
  return medications.filter((medication) => getMedicationStatus(medication, todayIso) === 'active')
}

export function sortMeasurementsNewestFirst(
  measurements: readonly HealthMeasurement[]
): HealthMeasurement[] {
  return [...measurements].sort((a, b) => {
    const byDate = b.measuredOn.localeCompare(a.measuredOn)
    return byDate !== 0 ? byDate : b.createdAt.localeCompare(a.createdAt)
  })
}

export function getLatestMeasurement(
  measurements: readonly HealthMeasurement[]
): HealthMeasurement | null {
  const sorted = sortMeasurementsNewestFirst(measurements)
  return sorted.length > 0 ? sorted[0]! : null
}

function formatDecimal(value: number): string {
  return String(value).replace('.', ',')
}

export function formatMeasurementSummary(
  measurement: Pick<
    HealthMeasurement,
    'weightKg' | 'heightCm' | 'systolic' | 'diastolic' | 'temperatureC'
  >
): string {
  const parts: string[] = []
  if (measurement.weightKg !== null) parts.push(`${formatDecimal(measurement.weightKg)} kg`)
  if (measurement.heightCm !== null) parts.push(`${formatDecimal(measurement.heightCm)} cm`)
  if (measurement.systolic !== null && measurement.diastolic !== null) {
    parts.push(`${measurement.systolic}/${measurement.diastolic} mmHg`)
  }
  if (measurement.temperatureC !== null) parts.push(`${formatDecimal(measurement.temperatureC)} °C`)
  return parts.length > 0 ? parts.join(' · ') : 'Belum ada angka tercatat'
}

/** Usia dalam tahun/bulan; null bila tanggal lahir kosong atau tidak masuk akal. */
export function getAgeLabel(birthDate: string | null, todayIso: string = getTodayIso()): string | null {
  if (!birthDate || !isValidIsoDate(birthDate) || birthDate > todayIso) return null
  const birth = new Date(parseIsoDate(birthDate)!)
  const today = new Date(parseIsoDate(todayIso)!)
  let months =
    (today.getUTCFullYear() - birth.getUTCFullYear()) * 12 +
    (today.getUTCMonth() - birth.getUTCMonth())
  if (today.getUTCDate() < birth.getUTCDate()) months -= 1
  months = Math.max(0, months)

  const years = Math.floor(months / 12)
  const remainingMonths = months % 12
  if (years === 0) return `${months} bulan`
  if (remainingMonths === 0) return `${years} tahun`
  return `${years} tahun ${remainingMonths} bulan`
}

export function getUpcomingVaccinations(
  vaccinations: readonly HealthVaccination[],
  todayIso: string = getTodayIso(),
  withinDays: number = 60
): HealthVaccination[] {
  const limit = addDays(todayIso, withinDays)
  return vaccinations
    .filter((vaccination) => {
      if (!vaccination.nextDueOn) return false
      const status = getDueStatus(vaccination.nextDueOn, todayIso)
      return status === 'soon' || (status === 'scheduled' && vaccination.nextDueOn <= limit)
    })
    .sort((a, b) => (a.nextDueOn ?? '').localeCompare(b.nextDueOn ?? ''))
}

export function getUpcomingFollowUps(
  visits: readonly HealthVisit[],
  todayIso: string = getTodayIso(),
  withinDays: number = 60
): HealthVisit[] {
  const limit = addDays(todayIso, withinDays)
  return visits
    .filter((visit) => {
      if (!visit.followUpOn) return false
      const status = getDueStatus(visit.followUpOn, todayIso)
      return status === 'soon' || (status === 'scheduled' && visit.followUpOn <= limit)
    })
    .sort((a, b) => (a.followUpOn ?? '').localeCompare(b.followUpOn ?? ''))
}

/** Pengingat yang layak ditampilkan: jadwal lewat atau mendekati, diurutkan dari yang paling mendesak. */
export function buildHealthAlerts(
  vaccinations: readonly HealthVaccination[],
  visits: readonly HealthVisit[],
  todayIso: string = getTodayIso()
): HealthAlert[] {
  const alerts: HealthAlert[] = []

  for (const vaccination of vaccinations) {
    if (!vaccination.nextDueOn) continue
    const status = getDueStatus(vaccination.nextDueOn, todayIso)
    if (status !== 'overdue' && status !== 'soon') continue
    const dose = vaccination.doseLabel ? ` (${vaccination.doseLabel})` : ''
    alerts.push({
      id: `vaccination-${vaccination.id}`,
      kind: 'vaccination',
      severity: status,
      title: `${vaccination.vaccineName}${dose}`,
      detail: vaccination.administeredOn
        ? `Dosis tercatat ${formatMediumDate(vaccination.administeredOn)}`
        : 'Dosis belum tercatat diberikan',
      date: vaccination.nextDueOn,
      route: '/health/vaccinations'
    })
  }

  for (const visit of visits) {
    if (!visit.followUpOn) continue
    const status = getDueStatus(visit.followUpOn, todayIso)
    if (status !== 'overdue' && status !== 'soon') continue
    const place = visit.place ? ` di ${visit.place}` : ''
    alerts.push({
      id: `visit-${visit.id}`,
      kind: 'follow_up',
      severity: status,
      title: `Kontrol lanjutan${place}`,
      detail: `Kunjungan ${formatMediumDate(visit.visitedOn)}${
        visit.doctorName ? ` dengan ${visit.doctorName}` : ''
      }`,
      date: visit.followUpOn,
      route: '/health/visits'
    })
  }

  return alerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'overdue' ? -1 : 1
    const byDate = a.date.localeCompare(b.date)
    return byDate !== 0 ? byDate : a.title.localeCompare(b.title, 'id')
  })
}

export function validateVaccinationInput(
  input: HealthVaccinationInput,
  todayIso: string = getTodayIso()
): string | null {
  if (!input.vaccineName.trim()) return 'Nama vaksin wajib diisi.'
  if (!input.administeredOn && !input.nextDueOn) {
    return 'Isi minimal tanggal pemberian atau tanggal jadwal berikutnya.'
  }
  if (input.administeredOn && !isValidIsoDate(input.administeredOn)) {
    return 'Tanggal pemberian tidak valid.'
  }
  if (input.nextDueOn && !isValidIsoDate(input.nextDueOn)) {
    return 'Tanggal jadwal berikutnya tidak valid.'
  }
  if (input.administeredOn && input.administeredOn > todayIso) {
    return 'Tanggal pemberian tidak boleh di masa mendatang.'
  }
  if (input.administeredOn && input.nextDueOn && input.nextDueOn < input.administeredOn) {
    return 'Jadwal berikutnya tidak boleh sebelum tanggal pemberian.'
  }
  return null
}

export function validateMedicationInput(input: HealthMedicationInput): string | null {
  if (!input.name.trim()) return 'Nama obat wajib diisi.'
  if (input.startedOn && !isValidIsoDate(input.startedOn)) return 'Tanggal mulai tidak valid.'
  if (input.endedOn && !isValidIsoDate(input.endedOn)) return 'Tanggal selesai tidak valid.'
  if (input.startedOn && input.endedOn && input.endedOn < input.startedOn) {
    return 'Tanggal selesai tidak boleh sebelum tanggal mulai.'
  }
  return null
}

export function validateMeasurementInput(
  input: HealthMeasurementInput,
  todayIso: string = getTodayIso()
): string | null {
  if (!input.measuredOn || !isValidIsoDate(input.measuredOn)) return 'Tanggal pengukuran tidak valid.'
  if (input.measuredOn > todayIso) return 'Tanggal pengukuran tidak boleh di masa mendatang.'

  const hasAny =
    input.weightKg !== null ||
    input.heightCm !== null ||
    input.systolic !== null ||
    input.diastolic !== null ||
    input.temperatureC !== null
  if (!hasAny) return 'Isi minimal satu angka pengukuran.'

  if (
    input.weightKg !== null &&
    (input.weightKg < HEALTH_MEASUREMENT_RANGES.weightKg.min ||
      input.weightKg > HEALTH_MEASUREMENT_RANGES.weightKg.max)
  ) {
    return 'Berat badan di luar rentang wajar.'
  }
  if (
    input.heightCm !== null &&
    (input.heightCm < HEALTH_MEASUREMENT_RANGES.heightCm.min ||
      input.heightCm > HEALTH_MEASUREMENT_RANGES.heightCm.max)
  ) {
    return 'Tinggi badan di luar rentang wajar.'
  }
  if (
    input.systolic !== null &&
    (input.systolic < HEALTH_MEASUREMENT_RANGES.systolic.min ||
      input.systolic > HEALTH_MEASUREMENT_RANGES.systolic.max)
  ) {
    return 'Tekanan sistolik di luar rentang wajar.'
  }
  if (
    input.diastolic !== null &&
    (input.diastolic < HEALTH_MEASUREMENT_RANGES.diastolic.min ||
      input.diastolic > HEALTH_MEASUREMENT_RANGES.diastolic.max)
  ) {
    return 'Tekanan diastolik di luar rentang wajar.'
  }
  if (
    input.temperatureC !== null &&
    (input.temperatureC < HEALTH_MEASUREMENT_RANGES.temperatureC.min ||
      input.temperatureC > HEALTH_MEASUREMENT_RANGES.temperatureC.max)
  ) {
    return 'Suhu tubuh di luar rentang wajar.'
  }
  if ((input.systolic === null) !== (input.diastolic === null)) {
    return 'Isi tekanan sistolik dan diastolik sekaligus, atau kosongkan keduanya.'
  }
  return null
}

export function validateVisitInput(
  input: HealthVisitInput,
  todayIso: string = getTodayIso()
): string | null {
  if (!input.visitedOn || !isValidIsoDate(input.visitedOn)) return 'Tanggal kunjungan tidak valid.'
  if (input.visitedOn > todayIso) return 'Tanggal kunjungan tidak boleh di masa mendatang.'
  if (input.followUpOn) {
    if (!isValidIsoDate(input.followUpOn)) return 'Tanggal kontrol lanjutan tidak valid.'
    if (input.followUpOn < input.visitedOn) {
      return 'Kontrol lanjutan tidak boleh sebelum tanggal kunjungan.'
    }
  }
  return null
}
