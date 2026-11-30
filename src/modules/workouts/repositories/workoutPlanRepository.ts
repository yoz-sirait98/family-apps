import { getSupabase } from '@/lib/supabase'
import type {
  ExerciseType,
  SaveWorkoutPlanInput,
  WorkoutPlanDetail,
  WorkoutPlanItem,
  WorkoutPlanSummary
} from '@/modules/workouts/types/workout'
import { mapWorkoutRepositoryError, runWorkoutQuery } from './workoutErrorMapper'

interface WorkoutPlanRow {
  id: string
  family_id: string
  member_id: string | null
  name: string
  description: string | null
  goal: string | null
  estimated_duration_minutes: number | null
  is_active: boolean
  created_at: string
  updated_at: string
  workout_plan_items?: Array<{ count: number }> | null
}

interface WorkoutPlanItemRow {
  id: string
  plan_id: string
  exercise_id: string
  sort_order: number
  sets_count: number | null
  reps_count: number | null
  duration_seconds: number | null
  rest_seconds: number | null
  target_weight_kg: number | string | null
  notes: string | null
  exercises:
    | {
        name: string
        exercise_type: ExerciseType
        muscle_group: string | null
        equipment: string | null
      }
    | Array<{
        name: string
        exercise_type: ExerciseType
        muscle_group: string | null
        equipment: string | null
      }>
    | null
}

function toNumberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function mapPlanSummaryRow(row: WorkoutPlanRow): WorkoutPlanSummary {
  const countEntry = Array.isArray(row.workout_plan_items) ? row.workout_plan_items[0] : null
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    name: row.name,
    description: row.description,
    goal: row.goal,
    estimatedDurationMinutes: row.estimated_duration_minutes,
    isActive: row.is_active,
    itemCount: countEntry?.count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapPlanItemRow(row: WorkoutPlanItemRow): WorkoutPlanItem {
  const exerciseMeta = Array.isArray(row.exercises) ? row.exercises[0] : row.exercises
  return {
    id: row.id,
    planId: row.plan_id,
    exerciseId: row.exercise_id,
    exerciseName: exerciseMeta?.name ?? 'Gerakan tidak ditemukan',
    exerciseType: exerciseMeta?.exercise_type ?? 'reps_weight',
    muscleGroup: exerciseMeta?.muscle_group ?? null,
    equipment: exerciseMeta?.equipment ?? null,
    sortOrder: row.sort_order,
    setsCount: row.sets_count,
    repsCount: row.reps_count,
    durationSeconds: row.duration_seconds,
    restSeconds: row.rest_seconds,
    targetWeightKg: toNumberOrNull(row.target_weight_kg),
    notes: row.notes
  }
}

export const workoutPlanRepository = {
  async listPlans(familyId: string): Promise<WorkoutPlanSummary[]> {
    const { data, error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('workout_plans')
          .select(
            'id, family_id, member_id, name, description, goal, estimated_duration_minutes, is_active, created_at, updated_at, workout_plan_items(count)'
          )
          .eq('family_id', familyId)
          .order('is_active', { ascending: false })
          .order('updated_at', { ascending: false }),
      'Gagal memuat daftar program latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal memuat daftar program latihan.')
    }

    return ((data ?? []) as WorkoutPlanRow[]).map(mapPlanSummaryRow)
  },

  async getPlanDetail(familyId: string, planId: string): Promise<WorkoutPlanDetail | null> {
    const { data: planData, error: planError } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('workout_plans')
          .select(
            'id, family_id, member_id, name, description, goal, estimated_duration_minutes, is_active, created_at, updated_at'
          )
          .eq('id', planId)
          .eq('family_id', familyId)
          .maybeSingle(),
      'Gagal memuat detail program latihan.'
    )

    if (planError) {
      throw mapWorkoutRepositoryError(planError, 'Gagal memuat detail program latihan.')
    }

    if (!planData) return null

    const { data: itemsData, error: itemsError } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('workout_plan_items')
          .select(
            'id, plan_id, exercise_id, sort_order, sets_count, reps_count, duration_seconds, rest_seconds, target_weight_kg, notes, exercises(name, exercise_type, muscle_group, equipment)'
          )
          .eq('plan_id', planId)
          .eq('family_id', familyId)
          .order('sort_order', { ascending: true }),
      'Gagal memuat daftar gerakan pada program latihan.'
    )

    if (itemsError) {
      throw mapWorkoutRepositoryError(itemsError, 'Gagal memuat daftar gerakan pada program latihan.')
    }

    const items = ((itemsData ?? []) as WorkoutPlanItemRow[]).map(mapPlanItemRow)
    const summary = mapPlanSummaryRow(planData as WorkoutPlanRow)

    return {
      ...summary,
      itemCount: items.length,
      items
    }
  },

  async savePlan(familyId: string, input: SaveWorkoutPlanInput): Promise<string> {
    const itemsPayload = input.items.map((item) => ({
      exercise_id: item.exerciseId,
      sets_count: item.setsCount,
      reps_count: item.repsCount,
      duration_seconds: item.durationSeconds,
      rest_seconds: item.restSeconds,
      target_weight_kg: item.targetWeightKg,
      notes: item.notes?.trim() || null
    }))

    const { data, error } = await runWorkoutQuery(
      () =>
        getSupabase().rpc('save_workout_plan', {
          p_family_id: familyId,
          p_plan_id: input.planId ?? null,
          p_member_id: input.memberId,
          p_name: input.name.trim(),
          p_description: input.description?.trim() || null,
          p_goal: input.goal?.trim() || null,
          p_estimated_duration_minutes: input.estimatedDurationMinutes,
          p_is_active: input.isActive,
          p_items: itemsPayload
        }),
      'Gagal menyimpan program latihan.'
    )

    if (error || typeof data !== 'string') {
      throw mapWorkoutRepositoryError(error, 'Gagal menyimpan program latihan.')
    }

    return data
  },

  async togglePlanActive(familyId: string, planId: string, isActive: boolean): Promise<void> {
    const { error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('workout_plans')
          .update({ is_active: isActive })
          .eq('id', planId)
          .eq('family_id', familyId),
      'Gagal mengubah status aktif program latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal mengubah status aktif program latihan.')
    }
  },

  async deletePlan(familyId: string, planId: string): Promise<void> {
    const { error } = await runWorkoutQuery(
      () =>
        getSupabase()
          .from('workout_plans')
          .delete()
          .eq('id', planId)
          .eq('family_id', familyId),
      'Gagal menghapus program latihan.'
    )

    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal menghapus program latihan.')
    }
  }
}
