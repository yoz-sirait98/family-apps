export type CycleFlow = 'none' | 'light' | 'medium' | 'heavy'

export type CycleMood = 'happy' | 'calm' | 'neutral' | 'irritable' | 'sad' | 'anxious'

export type CycleSymptom =
  | 'cramps'
  | 'headache'
  | 'bloating'
  | 'backache'
  | 'fatigue'
  | 'acne'
  | 'nausea'
  | 'cravings'
  | 'insomnia'
  | 'discharge'
  | 'dizziness'

export type CyclePhase = 'menstrual' | 'follicular' | 'fertile' | 'luteal'

export interface LabeledOption<T extends string> {
  value: T
  label: string
}

export const CYCLE_FLOWS: readonly LabeledOption<CycleFlow>[] = [
  { value: 'none', label: 'Tidak ada' },
  { value: 'light', label: 'Ringan' },
  { value: 'medium', label: 'Sedang' },
  { value: 'heavy', label: 'Deras' }
] as const

export const CYCLE_FLOW_LABELS: Record<CycleFlow, string> = {
  none: 'Tidak ada',
  light: 'Ringan',
  medium: 'Sedang',
  heavy: 'Deras'
}

export const CYCLE_MOODS: readonly LabeledOption<CycleMood>[] = [
  { value: 'happy', label: 'Senang' },
  { value: 'calm', label: 'Tenang' },
  { value: 'neutral', label: 'Biasa saja' },
  { value: 'irritable', label: 'Mudah tersinggung' },
  { value: 'sad', label: 'Sedih' },
  { value: 'anxious', label: 'Cemas' }
] as const

export const CYCLE_MOOD_LABELS: Record<CycleMood, string> = {
  happy: 'Senang',
  calm: 'Tenang',
  neutral: 'Biasa saja',
  irritable: 'Mudah tersinggung',
  sad: 'Sedih',
  anxious: 'Cemas'
}

export const CYCLE_SYMPTOMS: readonly LabeledOption<CycleSymptom>[] = [
  { value: 'cramps', label: 'Kram perut' },
  { value: 'headache', label: 'Sakit kepala' },
  { value: 'bloating', label: 'Perut kembung' },
  { value: 'backache', label: 'Punggung nyeri' },
  { value: 'fatigue', label: 'Lemas / lelah' },
  { value: 'acne', label: 'Jerawat' },
  { value: 'nausea', label: 'Mual' },
  { value: 'cravings', label: 'Ngidam makanan' },
  { value: 'insomnia', label: 'Sulit tidur' },
  { value: 'discharge', label: 'Keputihan' },
  { value: 'dizziness', label: 'Pusing' }
] as const

export const CYCLE_SYMPTOM_LABELS: Record<CycleSymptom, string> = {
  cramps: 'Kram perut',
  headache: 'Sakit kepala',
  bloating: 'Perut kembung',
  backache: 'Punggung nyeri',
  fatigue: 'Lemas / lelah',
  acne: 'Jerawat',
  nausea: 'Mual',
  cravings: 'Ngidam makanan',
  insomnia: 'Sulit tidur',
  discharge: 'Keputihan',
  dizziness: 'Pusing'
}

export interface CyclePhaseOption {
  value: CyclePhase
  label: string
  summary: string
}

export const CYCLE_PHASES: readonly CyclePhaseOption[] = [
  {
    value: 'menstrual',
    label: 'Haid',
    summary: 'Darah haid biasanya keluar pada hari-hari ini.'
  },
  {
    value: 'follicular',
    label: 'Folikuler',
    summary: 'Setelah haid, tubuh bersiap menuju masa subur.'
  },
  {
    value: 'fertile',
    label: 'Masa subur (perkiraan)',
    summary: 'Perkiraan masa subur dihitung dari rata-rata siklus Anda, bukan hasil pengukuran.'
  },
  {
    value: 'luteal',
    label: 'Luteal',
    summary: 'Fase setelah perkiraan ovulasi hingga haid berikutnya.'
  }
] as const

export const CYCLE_PHASE_LABELS: Record<CyclePhase, string> = {
  menstrual: 'Haid',
  follicular: 'Folikuler',
  fertile: 'Masa subur (perkiraan)',
  luteal: 'Luteal'
}

export const DEFAULT_CYCLE_LENGTH_DAYS = 28
export const DEFAULT_PERIOD_LENGTH_DAYS = 5
export const CYCLE_LENGTH_MIN_DAYS = 20
export const CYCLE_LENGTH_MAX_DAYS = 45
export const PERIOD_LENGTH_MIN_DAYS = 1
export const PERIOD_LENGTH_MAX_DAYS = 15

export interface CycleProfileSettings {
  cycleLengthDays: number
  periodLengthDays: number
}

export interface CycleProfile extends CycleProfileSettings {
  id: string
  familyId: string
  memberId: string
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface CyclePeriod {
  id: string
  familyId: string
  memberId: string
  startedOn: string
  endedOn: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface CycleDayLog {
  id: string
  familyId: string
  memberId: string
  logDate: string
  flow: CycleFlow | null
  painLevel: number | null
  mood: CycleMood | null
  notes: string | null
  symptoms: CycleSymptom[]
  createdAt: string
  updatedAt: string
}

export interface SaveCyclePeriodInput {
  startedOn: string
  endedOn: string | null
  notes: string | null
}

export interface SaveCycleDayLogInput {
  logDate: string
  flow: CycleFlow | null
  painLevel: number | null
  mood: CycleMood | null
  notes: string | null
  symptoms: CycleSymptom[]
}

export interface CycleStats {
  /** Selisih hari antar hari pertama haid yang tercatat, sudah difilter ke rentang wajar. */
  intervals: number[]
  averageCycleLength: number
  averagePeriodLength: number
  shortestCycle: number | null
  longestCycle: number | null
  variationDays: number | null
  isIrregular: boolean
  completedPeriodCount: number
  loggedCycleCount: number
  basisCount: number
}

export interface CycleWindow {
  periodStart: string
  periodEnd: string
  ovulationDate: string
  fertileStart: string
  fertileEnd: string
  isCurrent: boolean
  isPredicted: boolean
}

export interface CyclePrediction {
  hasData: boolean
  lastPeriodStart: string | null
  cycleDay: number | null
  activePeriod: CyclePeriod | null
  /** Ada periode yang belum ditutup dan sudah melewati perkiraan durasi. */
  hasOverdueOpenPeriod: boolean
  averageCycleLength: number
  averagePeriodLength: number
  nextPeriodStart: string | null
  nextPeriodEnd: string | null
  daysUntilNextPeriod: number | null
  isLate: boolean
  lateDays: number
  /** Catatan terakhir terlalu lama sehingga perkiraan kurang akurat. */
  isStale: boolean
  phase: CyclePhase
  confidenceDays: number
  basisCount: number
  isIrregular: boolean
  stats: CycleStats
  windows: CycleWindow[]
}
