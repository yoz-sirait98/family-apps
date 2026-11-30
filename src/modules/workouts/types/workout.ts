export type ExerciseType = 'reps_weight' | 'reps_only' | 'duration'

export interface ExerciseTypeOption {
  value: ExerciseType
  label: string
  shortLabel: string
  description: string
}

export const EXERCISE_TYPES: readonly ExerciseTypeOption[] = [
  {
    value: 'reps_weight',
    label: 'Repetisi & Beban',
    shortLabel: 'Beban',
    description: 'Cocok untuk dumbbell, barbell, atau latihan dengan beban (set, repetisi, kg).'
  },
  {
    value: 'reps_only',
    label: 'Repetisi (Bodyweight)',
    shortLabel: 'Repetisi',
    description: 'Cocok untuk push-up, squat, sit-up tanpa beban tambahan (set & repetisi).'
  },
  {
    value: 'duration',
    label: 'Durasi (Waktu)',
    shortLabel: 'Durasi',
    description: 'Cocok untuk plank, lari, stretching, atau kardio berbasis waktu (detik).'
  }
] as const

export interface ExerciseCategory {
  id: string
  familyId: string
  name: string
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface Exercise {
  id: string
  familyId: string
  categoryId: string | null
  name: string
  exerciseType: ExerciseType
  description: string | null
  instructions: string | null
  muscleGroup: string | null
  equipment: string | null
  mediaPath: string | null
  defaultDurationSeconds: number | null
  isArchived: boolean
  createdAt: string
  updatedAt: string
}

export interface ExerciseInput {
  id?: string | null
  categoryId: string | null
  name: string
  exerciseType: ExerciseType
  description: string | null
  instructions: string | null
  muscleGroup: string | null
  equipment: string | null
  mediaPath: string | null
  defaultDurationSeconds: number | null
}

export interface WorkoutPlanSummary {
  id: string
  familyId: string
  memberId: string | null
  name: string
  description: string | null
  goal: string | null
  estimatedDurationMinutes: number | null
  isActive: boolean
  itemCount: number
  createdAt: string
  updatedAt: string
}

export interface WorkoutPlanItem {
  id: string
  planId: string
  exerciseId: string
  exerciseName: string
  exerciseType: ExerciseType
  muscleGroup: string | null
  equipment: string | null
  sortOrder: number
  setsCount: number | null
  repsCount: number | null
  durationSeconds: number | null
  restSeconds: number | null
  targetWeightKg: number | null
  notes: string | null
}

export interface WorkoutPlanDetail extends WorkoutPlanSummary {
  items: WorkoutPlanItem[]
}

export interface WorkoutPlanItemInput {
  exerciseId: string
  setsCount: number | null
  repsCount: number | null
  durationSeconds: number | null
  restSeconds: number | null
  targetWeightKg: number | null
  notes: string | null
}

export interface SaveWorkoutPlanInput {
  planId?: string | null
  memberId: string | null
  name: string
  description: string | null
  goal: string | null
  estimatedDurationMinutes: number | null
  isActive: boolean
  items: WorkoutPlanItemInput[]
}

export type ExerciseCategoryFilter = 'all' | 'uncategorized' | string

export interface ExerciseFilterOptions {
  query: string
  categoryFilter: ExerciseCategoryFilter
  typeFilter: ExerciseType | 'all'
}

export type PlanMemberFilter = 'all' | 'family' | string

export interface WorkoutPlanFilterOptions {
  query: string
  memberFilter: PlanMemberFilter
  activeOnly: boolean
}
