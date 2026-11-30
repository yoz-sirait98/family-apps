import { getSupabase } from '@/lib/supabase'
import type { ExerciseCategory } from '@/modules/workouts/types/workout'
import { mapWorkoutRepositoryError, runWorkoutQuery } from './workoutErrorMapper'

interface ExerciseCategoryRow {
  id: string
  family_id: string
  name: string
  sort_order: number
  created_at: string
  updated_at: string
}

function mapRow(row: ExerciseCategoryRow): ExerciseCategory {
  return {
    id: row.id,
    familyId: row.family_id,
    name: row.name,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export const exerciseCategoryRepository = {
  async listCategories(familyId: string): Promise<ExerciseCategory[]> {
    const { data, error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('exercise_categories')
          .select('id, family_id, name, sort_order, created_at, updated_at')
          .eq('family_id', familyId)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
      'Gagal memuat daftar kategori latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal memuat daftar kategori latihan.')
    }

    return ((data ?? []) as ExerciseCategoryRow[]).map(mapRow)
  },

  async createCategory(familyId: string, name: string, sortOrder = 0): Promise<ExerciseCategory> {
    const cleanName = name.trim()
    if (!cleanName) {
      throw new Error('Nama kategori wajib diisi.')
    }

    const { data, error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('exercise_categories')
          .insert({
            family_id: familyId,
            name: cleanName,
            sort_order: sortOrder
          })
          .select('id, family_id, name, sort_order, created_at, updated_at')
          .single(),
      'Gagal menambahkan kategori latihan.'
    )

    if (error || !data) {
      throw mapWorkoutRepositoryError(error, 'Gagal menambahkan kategori latihan.')
    }

    return mapRow(data as ExerciseCategoryRow)
  },

  async renameCategory(familyId: string, categoryId: string, name: string): Promise<ExerciseCategory> {
    const cleanName = name.trim()
    if (!cleanName) {
      throw new Error('Nama kategori wajib diisi.')
    }

    const { data, error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('exercise_categories')
          .update({ name: cleanName })
          .eq('id', categoryId)
          .eq('family_id', familyId)
          .select('id, family_id, name, sort_order, created_at, updated_at')
          .single(),
      'Gagal mengubah nama kategori latihan.'
    )

    if (error || !data) {
      throw mapWorkoutRepositoryError(error, 'Gagal mengubah nama kategori latihan.')
    }

    return mapRow(data as ExerciseCategoryRow)
  },

  async deleteCategory(familyId: string, categoryId: string): Promise<void> {
    const { error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('exercise_categories')
          .delete()
          .eq('id', categoryId)
          .eq('family_id', familyId),
      'Gagal menghapus kategori latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal menghapus kategori latihan.')
    }
  }
}
