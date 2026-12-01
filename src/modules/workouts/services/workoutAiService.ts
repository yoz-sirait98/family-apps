import { aiService, type AiGatewayResult } from '@/services/aiService'
import type {
  Exercise,
  ExerciseInput,
  ExerciseType,
  WorkoutPlanDetail,
  WorkoutPlanItemInput
} from '@/modules/workouts/types/workout'

export type WorkoutAdaptMode = 'quick_15' | 'low_impact' | 'progression' | 'custom'

export interface AiExerciseDraft {
  name: string
  exerciseType: ExerciseType
  muscleGroup: string | null
  equipment: string | null
  description: string | null
  instructions: string | null
  defaultDurationSeconds: number | null
}

export interface AiWorkoutPlanItemDraft {
  existingExerciseId: string | null
  exerciseName: string
  exerciseType: ExerciseType
  muscleGroup: string | null
  equipment: string | null
  instructions: string | null
  setsCount: number | null
  repsCount: number | null
  durationSeconds: number | null
  restSeconds: number | null
  targetWeightKg: number | null
  notes: string | null
}

export interface AiWorkoutPlanDraft {
  name: string
  goal: string | null
  estimatedDurationMinutes: number | null
  description: string | null
  safetyNote: string | null
  items: AiWorkoutPlanItemDraft[]
}

export interface GenerateExercisesResponse {
  exercises: AiExerciseDraft[]
}

export interface GenerateWorkoutPlanResponse {
  plan: AiWorkoutPlanDraft
}

export interface PendingWorkoutPlanHandoff {
  name: string
  memberId: string | null
  goal: string | null
  estimatedDurationMinutes: number | null
  description: string | null
  safetyNote: string | null
  items: WorkoutPlanItemInput[]
  remainingToday: number | null
}

let pendingPlanDraft: PendingWorkoutPlanHandoff | null = null

export function setPendingAiWorkoutPlan(handoff: PendingWorkoutPlanHandoff): void {
  pendingPlanDraft = handoff
}

export function consumePendingAiWorkoutPlan(): PendingWorkoutPlanHandoff | null {
  if (!pendingPlanDraft) return null
  const current = pendingPlanDraft
  pendingPlanDraft = null
  return current
}

export function toExerciseInput(draft: AiExerciseDraft, categoryId: string | null = null): ExerciseInput {
  return {
    categoryId,
    name: draft.name.trim(),
    exerciseType: draft.exerciseType,
    description: draft.description?.trim() || null,
    instructions: draft.instructions?.trim() || null,
    muscleGroup: draft.muscleGroup?.trim() || null,
    equipment: draft.equipment?.trim() || null,
    mediaPath: null,
    defaultDurationSeconds:
      draft.exerciseType === 'duration' ? (draft.defaultDurationSeconds ?? 45) : null
  }
}

/**
 * Memastikan setiap item dalam draf AI terhubung ke UUID Exercise di pustaka keluarga.
 * Jika AI menyarankan gerakan baru yang belum ada, otomatis disimpan terlebih dahulu.
 */
export async function resolveAiPlanToHandoff(
  draft: AiWorkoutPlanDraft,
  options: {
    memberId: string | null
    remainingToday: number | null
    existingExercises: readonly Exercise[]
    saveManyExercises: (inputs: ExerciseInput[]) => Promise<Exercise[]>
  }
): Promise<{ handoff: PendingWorkoutPlanHandoff; createdExercisesCount: number }> {
  const byId = new Map<string, Exercise>()
  const byLowerName = new Map<string, Exercise>()
  for (const ex of options.existingExercises) {
    byId.set(ex.id, ex)
    byLowerName.set(ex.name.trim().toLowerCase(), ex)
  }

  const missingInputs: ExerciseInput[] = []
  const seenMissing = new Set<string>()

  for (const item of draft.items) {
    const known =
      (item.existingExerciseId && byId.get(item.existingExerciseId)) ||
      byLowerName.get(item.exerciseName.trim().toLowerCase())
    if (!known) {
      const lower = item.exerciseName.trim().toLowerCase()
      if (!seenMissing.has(lower)) {
        seenMissing.add(lower)
        missingInputs.push({
          categoryId: null,
          name: item.exerciseName.trim(),
          exerciseType: item.exerciseType,
          description: null,
          instructions: item.instructions?.trim() || null,
          muscleGroup: item.muscleGroup?.trim() || null,
          equipment: item.equipment?.trim() || null,
          mediaPath: null,
          defaultDurationSeconds:
            item.exerciseType === 'duration' ? (item.durationSeconds ?? 45) : null
        })
      }
    }
  }

  if (missingInputs.length > 0) {
    const created = await options.saveManyExercises(missingInputs)
    for (const ex of created) {
      byId.set(ex.id, ex)
      byLowerName.set(ex.name.trim().toLowerCase(), ex)
    }
  }

  const resolvedItems: WorkoutPlanItemInput[] = []
  for (const item of draft.items) {
    const matched =
      (item.existingExerciseId && byId.get(item.existingExerciseId)) ||
      byLowerName.get(item.exerciseName.trim().toLowerCase())
    if (!matched) continue

    resolvedItems.push({
      exerciseId: matched.id,
      setsCount: item.setsCount ?? 3,
      repsCount: matched.exerciseType === 'duration' ? null : (item.repsCount ?? 10),
      durationSeconds:
        matched.exerciseType === 'duration' ? (item.durationSeconds ?? 45) : null,
      restSeconds: item.restSeconds ?? 45,
      targetWeightKg: matched.exerciseType === 'reps_weight' ? item.targetWeightKg : null,
      notes: item.notes?.trim() || null
    })
  }

  return {
    handoff: {
      name: draft.name,
      memberId: options.memberId,
      goal: draft.goal,
      estimatedDurationMinutes: draft.estimatedDurationMinutes,
      description: draft.description,
      safetyNote: draft.safetyNote,
      items: resolvedItems,
      remainingToday: options.remainingToday
    },
    createdExercisesCount: missingInputs.length
  }
}

export const workoutAiService = {
  async generateExercises(
    familyId: string,
    input: { promptText: string; count?: number }
  ): Promise<AiGatewayResult<GenerateExercisesResponse>> {
    return aiService.invoke<GenerateExercisesResponse>(familyId, 'workout.generate_exercises', {
      promptText: input.promptText.trim(),
      count: input.count ?? 6
    })
  },

  async generatePlan(
    familyId: string,
    input: {
      memberName?: string | null
      goal: string
      durationMinutes: number
      level: string
      equipment: string
      constraints?: string
    }
  ): Promise<AiGatewayResult<GenerateWorkoutPlanResponse>> {
    return aiService.invoke<GenerateWorkoutPlanResponse>(familyId, 'workout.generate_plan', {
      memberName: input.memberName?.trim() || undefined,
      goal: input.goal.trim(),
      durationMinutes: input.durationMinutes,
      level: input.level.trim(),
      equipment: input.equipment.trim(),
      constraints: input.constraints?.trim() || undefined
    })
  },

  async adaptPlan(
    familyId: string,
    input: {
      mode: WorkoutAdaptMode
      customRequest?: string
      currentPlan: WorkoutPlanDetail
    }
  ): Promise<AiGatewayResult<GenerateWorkoutPlanResponse>> {
    return aiService.invoke<GenerateWorkoutPlanResponse>(familyId, 'workout.adapt_plan', {
      mode: input.mode,
      customRequest: input.customRequest?.trim() || undefined,
      currentPlan: {
        name: input.currentPlan.name,
        goal: input.currentPlan.goal,
        estimatedDurationMinutes: input.currentPlan.estimatedDurationMinutes,
        description: input.currentPlan.description,
        items: input.currentPlan.items.map((item) => ({
          existingExerciseId: item.exerciseId,
          exerciseName: item.exerciseName,
          exerciseType: item.exerciseType,
          muscleGroup: item.muscleGroup,
          equipment: item.equipment,
          setsCount: item.setsCount,
          repsCount: item.repsCount,
          durationSeconds: item.durationSeconds,
          restSeconds: item.restSeconds,
          targetWeightKg: item.targetWeightKg,
          notes: item.notes
        }))
      }
    })
  }
}
