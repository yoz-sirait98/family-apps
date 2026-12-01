import { describe, expect, it, vi } from 'vitest'
import {
  consumePendingAiWorkoutPlan,
  resolveAiPlanToHandoff,
  setPendingAiWorkoutPlan,
  toExerciseInput,
  type AiWorkoutPlanDraft
} from '../services/workoutAiService'
import type { Exercise, ExerciseInput } from '@/modules/workouts/types/workout'

function makeExercise(overrides: Partial<Exercise>): Exercise {
  return {
    id: 'ex-1',
    familyId: 'fam-1',
    categoryId: null,
    name: 'Push Up',
    exerciseType: 'reps_only',
    description: null,
    instructions: null,
    muscleGroup: 'Dada',
    equipment: 'Tanpa alat',
    mediaPath: null,
    defaultDurationSeconds: null,
    isArchived: false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides
  }
}

describe('workoutAiService', () => {
  it('mengonversi AiExerciseDraft menjadi ExerciseInput sesuai tipe gerakan', () => {
    const durationInput = toExerciseInput(
      {
        name: '  Plank  ',
        exerciseType: 'duration',
        muscleGroup: 'Core',
        equipment: 'Matras',
        description: null,
        instructions: 'Tahan tubuh lurus.',
        defaultDurationSeconds: 45
      },
      'cat-1'
    )
    expect(durationInput.name).toBe('Plank')
    expect(durationInput.categoryId).toBe('cat-1')
    expect(durationInput.defaultDurationSeconds).toBe(45)

    const repsInput = toExerciseInput({
      name: 'Squat',
      exerciseType: 'reps_only',
      muscleGroup: 'Kaki',
      equipment: null,
      description: null,
      instructions: null,
      defaultDurationSeconds: 60
    })
    expect(repsInput.defaultDurationSeconds).toBeNull()
  })

  it('memakai gerakan pustaka yang sudah ada dan otomatis menyimpan gerakan baru untuk draf program', async () => {
    const existing: Exercise[] = [
      makeExercise({ id: 'ex-pushup', name: 'Push Up', exerciseType: 'reps_only' })
    ]

    const saveManyMock = vi.fn(async (inputs: ExerciseInput[]): Promise<Exercise[]> =>
      inputs.map((inp, idx) =>
        makeExercise({
          id: `ex-new-${idx + 1}`,
          name: inp.name,
          exerciseType: inp.exerciseType,
          defaultDurationSeconds: inp.defaultDurationSeconds
        })
      )
    )

    const draft: AiWorkoutPlanDraft = {
      name: 'Full Body 20 Menit',
      goal: 'Kebugaran harian',
      estimatedDurationMinutes: 20,
      description: 'Pemanasan 3 menit',
      safetyNote: 'Hentikan bila nyeri sendi.',
      items: [
        {
          existingExerciseId: 'ex-pushup',
          exerciseName: 'Push Up',
          exerciseType: 'reps_only',
          muscleGroup: 'Dada',
          equipment: 'Tanpa alat',
          instructions: null,
          setsCount: 3,
          repsCount: 12,
          durationSeconds: null,
          restSeconds: 45,
          targetWeightKg: null,
          notes: null
        },
        {
          existingExerciseId: null,
          exerciseName: 'Plank',
          exerciseType: 'duration',
          muscleGroup: 'Core',
          equipment: 'Matras',
          instructions: 'Jaga punggung rata.',
          setsCount: 3,
          repsCount: null,
          durationSeconds: 40,
          restSeconds: 30,
          targetWeightKg: null,
          notes: 'Napas teratur'
        }
      ]
    }

    const result = await resolveAiPlanToHandoff(draft, {
      memberId: 'mem-1',
      remainingToday: 42,
      existingExercises: existing,
      saveManyExercises: saveManyMock
    })

    expect(result.createdExercisesCount).toBe(1)
    expect(saveManyMock).toHaveBeenCalledTimes(1)
    expect(result.handoff.items).toHaveLength(2)
    expect(result.handoff.items[0]?.exerciseId).toBe('ex-pushup')
    expect(result.handoff.items[1]?.exerciseId).toBe('ex-new-1')
    expect(result.handoff.items[1]?.durationSeconds).toBe(40)
    expect(result.handoff.items[1]?.repsCount).toBeNull()

    setPendingAiWorkoutPlan(result.handoff)
    const consumed = consumePendingAiWorkoutPlan()
    expect(consumed?.name).toBe('Full Body 20 Menit')
    expect(consumePendingAiWorkoutPlan()).toBeNull()
  })
})
