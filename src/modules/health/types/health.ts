export type BloodType = 'A' | 'B' | 'AB' | 'O' | 'unknown'

export interface LabeledOption<T extends string> {
  value: T
  label: string
}

export const BLOOD_TYPES: readonly LabeledOption<BloodType>[] = [
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
  { value: 'AB', label: 'AB' },
  { value: 'O', label: 'O' },
  { value: 'unknown', label: 'Belum tahu' }
] as const

export const BLOOD_TYPE_LABELS: Record<BloodType, string> = {
  A: 'A',
  B: 'B',
  AB: 'AB',
  O: 'O',
  unknown: 'Belum tahu'
}

export type HealthDueStatus = 'overdue' | 'soon' | 'scheduled' | 'none'

export const HEALTH_DUE_STATUS_LABELS: Record<HealthDueStatus, string> = {
  overdue: 'Terlambat',
  soon: 'Segera',
  scheduled: 'Terjadwal',
  none: 'Tanpa jadwal'
}

export interface HealthProfile {
  id: string
  familyId: string
  memberId: string
  bloodType: BloodType
  allergies: string | null
  conditions: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface HealthProfileInput {
  bloodType: BloodType
  allergies: string | null
  conditions: string | null
  notes: string | null
}

export interface HealthVaccination {
  id: string
  familyId: string
  memberId: string
  vaccineName: string
  doseLabel: string | null
  administeredOn: string | null
  nextDueOn: string | null
  place: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface HealthVaccinationInput {
  vaccineName: string
  doseLabel: string | null
  administeredOn: string | null
  nextDueOn: string | null
  place: string | null
  notes: string | null
}

export interface HealthMedication {
  id: string
  familyId: string
  memberId: string
  name: string
  dose: string | null
  frequency: string | null
  purpose: string | null
  startedOn: string | null
  endedOn: string | null
  isActive: boolean
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface HealthMedicationInput {
  name: string
  dose: string | null
  frequency: string | null
  purpose: string | null
  startedOn: string | null
  endedOn: string | null
  isActive: boolean
  notes: string | null
}

export interface HealthMeasurement {
  id: string
  familyId: string
  memberId: string
  measuredOn: string
  weightKg: number | null
  heightCm: number | null
  systolic: number | null
  diastolic: number | null
  temperatureC: number | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface HealthMeasurementInput {
  measuredOn: string
  weightKg: number | null
  heightCm: number | null
  systolic: number | null
  diastolic: number | null
  temperatureC: number | null
  notes: string | null
}

export interface HealthVisit {
  id: string
  familyId: string
  memberId: string
  visitedOn: string
  place: string | null
  doctorName: string | null
  reason: string | null
  diagnosis: string | null
  followUpOn: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface HealthVisitInput {
  visitedOn: string
  place: string | null
  doctorName: string | null
  reason: string | null
  diagnosis: string | null
  followUpOn: string | null
  notes: string | null
}

export type HealthAlertKind = 'vaccination' | 'follow_up'

export interface HealthAlert {
  id: string
  kind: HealthAlertKind
  severity: 'overdue' | 'soon'
  title: string
  detail: string
  date: string
  route: string
}

export const HEALTH_MEASUREMENT_RANGES = {
  weightKg: { min: 0.1, max: 500 },
  heightCm: { min: 10, max: 300 },
  systolic: { min: 50, max: 260 },
  diastolic: { min: 30, max: 180 },
  temperatureC: { min: 30, max: 45 }
} as const

export const HEALTH_SOON_DAYS = 30
