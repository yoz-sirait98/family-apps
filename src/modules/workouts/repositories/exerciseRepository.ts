import { getSupabase } from '@/lib/supabase'
import type { Exercise, ExerciseInput, ExerciseType } from '@/modules/workouts/types/workout'
import { mapWorkoutRepositoryError, runWorkoutQuery } from './workoutErrorMapper'

interface ExerciseRow {
  id: string
  family_id: string
  category_id: string | null
  name: string
  exercise_type: ExerciseType
  description: string | null
  instructions: string | null
  muscle_group: string | null
  equipment: string | null
  media_path: string | null
  default_duration_seconds: number | null
  is_archived: boolean
  created_at: string
  updated_at: string
}

const EXERCISE_SELECT =
  'id, family_id, category_id, name, exercise_type, description, instructions, muscle_group, equipment, media_path, default_duration_seconds, is_archived, created_at, updated_at'

function mapExerciseRow(row: ExerciseRow): Exercise {
  return {
    id: row.id,
    familyId: row.family_id,
    categoryId: row.category_id,
    name: row.name,
    exerciseType: row.exercise_type,
    description: row.description,
    instructions: row.instructions,
    muscleGroup: row.muscle_group,
    equipment: row.equipment,
    mediaPath: row.media_path,
    defaultDurationSeconds: row.default_duration_seconds,
    isArchived: row.is_archived,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function cleanOptionalText(value: string | null): string | null {
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export const exerciseRepository = {
  async listExercises(familyId: string): Promise<Exercise[]> {
    const { data, error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('exercises')
          .select(EXERCISE_SELECT)
          .eq('family_id', familyId)
          .eq('is_archived', false)
          .order('name', { ascending: true }),
      'Gagal memuat daftar gerakan latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal memuat daftar gerakan latihan.')
    }

    return ((data ?? []) as ExerciseRow[]).map(mapExerciseRow)
  },

  async getExerciseById(familyId: string, exerciseId: string): Promise<Exercise | null> {
    const { data, error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('exercises')
          .select(EXERCISE_SELECT)
          .eq('id', exerciseId)
          .eq('family_id', familyId)
          .maybeSingle(),
      'Gagal memuat detail gerakan latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal memuat detail gerakan latihan.')
    }

    return data ? mapExerciseRow(data as ExerciseRow) : null
  },

  async createExercise(familyId: string, input: ExerciseInput): Promise<Exercise> {
    const payload = {
      family_id: familyId,
      category_id: input.categoryId,
      name: input.name.trim(),
      exercise_type: input.exerciseType,
      description: cleanOptionalText(input.description),
      instructions: cleanOptionalText(input.instructions),
      muscle_group: cleanOptionalText(input.muscleGroup),
      equipment: cleanOptionalText(input.equipment),
      media_path: cleanOptionalText(input.mediaPath),
      default_duration_seconds: input.defaultDurationSeconds
    }

    const { data, error } = await runWorkoutQuery(
      () => getSupabase().from('exercises').insert(payload).select(EXERCISE_SELECT).single(),
      'Gagal menyimpan gerakan latihan.'
    )

    if (error || !data) {
      throw mapWorkoutRepositoryError(error, 'Gagal menyimpan gerakan latihan.')
    }

    return mapExerciseRow(data as ExerciseRow)
  },

  async createManyExercises(familyId: string, inputs: ExerciseInput[]): Promise<Exercise[]> {
    if (inputs.length === 0) return []

    const rows = inputs.map((input) => ({
      family_id: familyId,
      category_id: input.categoryId,
      name: input.name.trim(),
      exercise_type: input.exerciseType,
      description: cleanOptionalText(input.description),
      instructions: cleanOptionalText(input.instructions),
      muscle_group: cleanOptionalText(input.muscleGroup),
      equipment: cleanOptionalText(input.equipment),
      media_path: null,
      default_duration_seconds: input.defaultDurationSeconds
    }))

    const { data, error } = await runWorkoutQuery(
      () => getSupabase().from('exercises').insert(rows).select(EXERCISE_SELECT),
      'Gagal menyimpan daftar gerakan latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal menyimpan daftar gerakan latihan.')
    }

    return ((data ?? []) as ExerciseRow[]).map(mapExerciseRow)
  },

  async updateExercise(familyId: string, exerciseId: string, input: ExerciseInput): Promise<Exercise> {
    const payload = {
      category_id: input.categoryId,
      name: input.name.trim(),
      exercise_type: input.exerciseType,
      description: cleanOptionalText(input.description),
      instructions: cleanOptionalText(input.instructions),
      muscle_group: cleanOptionalText(input.muscleGroup),
      equipment: cleanOptionalText(input.equipment),
      media_path: cleanOptionalText(input.mediaPath),
      default_duration_seconds: input.defaultDurationSeconds
    }

    const { data, error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('exercises')
          .update(payload)
          .eq('id', exerciseId)
          .eq('family_id', familyId)
          .select(EXERCISE_SELECT)
          .single(),
      'Gagal memperbarui gerakan latihan.'
    )

    if (error || !data) {
      throw mapWorkoutRepositoryError(error, 'Gagal memperbarui gerakan latihan.')
    }

    return mapExerciseRow(data as ExerciseRow)
  },

  async deleteExercise(familyId: string, exerciseId: string): Promise<void> {
    const { error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('exercises')
          .delete()
          .eq('id', exerciseId)
          .eq('family_id', familyId),
      'Gagal menghapus gerakan latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal menghapus gerakan latihan.')
    }
  }
}
