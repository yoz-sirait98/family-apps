import { describe, expect, it } from 'vitest'
import { mapWorkoutRepositoryError } from '@/modules/workouts/repositories/workoutErrorMapper'

describe('workoutErrorMapper', () => {
  it('maps missing migration 007 RPC or columns to helpful guidance', () => {
    const err = mapWorkoutRepositoryError(
      { code: '42883', message: 'function public.save_workout_plan does not exist' },
      'fallback'
    )
    expect(err.message).toMatch(/007_workout_module\.sql/)
  })

  it('maps FK violation when deleting an exercise used in a plan', () => {
    const err = mapWorkoutRepositoryError(
      {
        code: '23503',
        message: 'update or delete on table "exercises" violates foreign key constraint "workout_plan_items_exercise_family_fkey"'
      },
      'fallback'
    )
    expect(err.message).toMatch(/masih dipakai di salah satu program latihan/i)
  })

  it('maps duplicate category name and auth errors', () => {
    expect(mapWorkoutRepositoryError({ code: '23505', message: 'duplicate key' }, 'fallback').message).toMatch(
      /sudah dipakai/i
    )
    expect(mapWorkoutRepositoryError({ code: '42501', message: 'permission denied' }, 'fallback').message).toMatch(
      /izin|berakhir/i
    )
  })

  it('maps network errors', () => {
    const err = mapWorkoutRepositoryError({ message: 'Failed to fetch' }, 'fallback')
    expect(err.message).toMatch(/koneksi internet/i)
  })
})
