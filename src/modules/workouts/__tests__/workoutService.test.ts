import { describe, expect, it } from 'vitest'
import {
  filterExercises,
  filterWorkoutPlans,
  formatDurationSeconds,
  formatPlanItemTarget,
  validateExerciseInput,
  validateWorkoutPlanInput
} from '@/modules/workouts/services/workoutService'
import type { Exercise, WorkoutPlanSummary } from '@/modules/workouts/types/workout'

const sampleExercises: Exercise[] = [
  {
    id: 'ex-1',
    familyId: 'fam-1',
    categoryId: 'cat-1',
    name: 'Dumbbell Goblet Squat',
    exerciseType: 'reps_weight',
    description: 'Latihan kaki dasar',
    instructions: null,
    muscleGroup: 'Kaki',
    equipment: 'Dumbbell',
    mediaPath: null,
    defaultDurationSeconds: null,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  },
  {
    id: 'ex-2',
    familyId: 'fam-1',
    categoryId: 'cat-1',
    name: 'Push-Up',
    exerciseType: 'reps_only',
    description: null,
    instructions: null,
    muscleGroup: 'Dada',
    equipment: 'Tanpa Alat',
    mediaPath: null,
    defaultDurationSeconds: null,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  },
  {
    id: 'ex-3',
    familyId: 'fam-1',
    categoryId: null,
    name: 'Plank',
    exerciseType: 'duration',
    description: 'Ketahanan otot inti',
    instructions: null,
    muscleGroup: 'Core',
    equipment: 'Matras',
    mediaPath: null,
    defaultDurationSeconds: 45,
    isArchived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]

const samplePlans: WorkoutPlanSummary[] = [
  {
    id: 'plan-1',
    familyId: 'fam-1',
    memberId: null,
    name: 'Full Body Keluarga',
    description: 'Latihan bersama akhir pekan',
    goal: 'Kebugaran harian',
    estimatedDurationMinutes: 30,
    isActive: true,
    itemCount: 5,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z'
  },
  {
    id: 'plan-2',
    familyId: 'fam-1',
    memberId: 'mem-1',
    name: 'Upper Body Dumbbell',
    description: null,
    goal: 'Kekuatan lengan',
    estimatedDurationMinutes: 40,
    isActive: false,
    itemCount: 4,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
]

describe('workoutService', () => {
  it('formats duration seconds cleanly', () => {
    expect(formatDurationSeconds(null)).toBe('')
    expect(formatDurationSeconds(0)).toBe('')
    expect(formatDurationSeconds(45)).toBe('45 dtk')
    expect(formatDurationSeconds(60)).toBe('1 mnt')
    expect(formatDurationSeconds(90)).toBe('1 mnt 30 dtk')
  })

  it('formats plan item targets according to exercise type', () => {
    expect(
      formatPlanItemTarget({
        exerciseType: 'reps_weight',
        setsCount: 3,
        repsCount: 12,
        targetWeightKg: 10,
        durationSeconds: null,
        restSeconds: 60
      })
    ).toBe('3 set × 12 rep · 10 kg · istirahat 1 mnt')

    expect(
      formatPlanItemTarget({
        exerciseType: 'reps_only',
        setsCount: 4,
        repsCount: 15,
        targetWeightKg: 20,
        durationSeconds: null,
        restSeconds: 45
      })
    ).toBe('4 set × 15 rep · istirahat 45 dtk')

    expect(
      formatPlanItemTarget({
        exerciseType: 'duration',
        setsCount: 3,
        repsCount: null,
        targetWeightKg: null,
        durationSeconds: 45,
        restSeconds: 30
      })
    ).toBe('3 set × 45 dtk · istirahat 30 dtk')

    expect(
      formatPlanItemTarget({
        exerciseType: 'duration',
        setsCount: null,
        repsCount: null,
        targetWeightKg: null,
        durationSeconds: null,
        restSeconds: null
      })
    ).toBe('Target fleksibel')
  })

  it('filters exercises by query, category, and type', () => {
    expect(
      filterExercises(sampleExercises, { query: 'squat', categoryFilter: 'all', typeFilter: 'all' }).map(
        (e) => e.id
      )
    ).toEqual(['ex-1'])

    expect(
      filterExercises(sampleExercises, {
        query: '',
        categoryFilter: 'uncategorized',
        typeFilter: 'all'
      }).map((e) => e.id)
    ).toEqual(['ex-3'])

    expect(
      filterExercises(sampleExercises, {
        query: '',
        categoryFilter: 'cat-1',
        typeFilter: 'reps_only'
      }).map((e) => e.id)
    ).toEqual(['ex-2'])
  })

  it('filters workout plans by member, active status, and query', () => {
    expect(
      filterWorkoutPlans(samplePlans, { query: '', memberFilter: 'family', activeOnly: false }).map(
        (p) => p.id
      )
    ).toEqual(['plan-1'])

    expect(
      filterWorkoutPlans(samplePlans, { query: '', memberFilter: 'mem-1', activeOnly: true })
    ).toEqual([])

    expect(
      filterWorkoutPlans(samplePlans, { query: 'lengan', memberFilter: 'all', activeOnly: false }).map(
        (p) => p.id
      )
    ).toEqual(['plan-2'])
  })

  it('validates exercise and workout plan inputs', () => {
    expect(
      validateExerciseInput({
        categoryId: null,
        name: '   ',
        exerciseType: 'reps_only',
        description: null,
        instructions: null,
        muscleGroup: null,
        equipment: null,
        mediaPath: null,
        defaultDurationSeconds: null
      })
    ).toMatch(/wajib diisi/i)

    expect(
      validateWorkoutPlanInput({
        memberId: null,
        name: 'Full Body',
        description: null,
        goal: null,
        estimatedDurationMinutes: 30,
        isActive: true,
        items: []
      })
    ).toMatch(/minimal 1 gerakan/i)

    expect(
      validateWorkoutPlanInput({
        memberId: null,
        name: 'Full Body',
        description: null,
        goal: null,
        estimatedDurationMinutes: 30,
        isActive: true,
        items: [
          {
            exerciseId: 'ex-1',
            setsCount: 3,
            repsCount: 10,
            durationSeconds: null,
            restSeconds: 60,
            targetWeightKg: 8,
            notes: null
          }
        ]
      })
    ).toBeNull()
  })
})
