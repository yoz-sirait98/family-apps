import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { exerciseCategoryRepository } from '@/modules/workouts/repositories/exerciseCategoryRepository'
import { exerciseRepository } from '@/modules/workouts/repositories/exerciseRepository'
import { exerciseStorageRepository } from '@/modules/workouts/repositories/exerciseStorageRepository'
import { workoutPlanRepository } from '@/modules/workouts/repositories/workoutPlanRepository'
import {
  prepareExerciseImageUpload,
  validateExerciseInput,
  validateWorkoutPlanInput
} from '@/modules/workouts/services/workoutService'
import type {
  Exercise,
  ExerciseCategory,
  ExerciseInput,
  SaveWorkoutPlanInput,
  WorkoutPlanDetail,
  WorkoutPlanSummary
} from '@/modules/workouts/types/workout'

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export const useWorkoutsStore = defineStore('workouts', () => {
  const householdStore = useHouseholdStore()

  const categories = ref<ExerciseCategory[]>([])
  const exercises = ref<Exercise[]>([])
  const plans = ref<WorkoutPlanSummary[]>([])
  const mediaUrls = ref<Record<string, string>>({})
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let loadPromise: Promise<void> | null = null

  const activePlansCount = computed(() => plans.value.filter((p) => p.isActive).length)

  function requireFamilyId(): string {
    const familyId = householdStore.family?.id
    if (!familyId) {
      throw new Error('Profil keluarga belum tersedia. Muat ulang halaman lalu coba lagi.')
    }
    return familyId
  }

  async function hydrateMediaUrls(paths: Array<string | null>): Promise<void> {
    const missing = paths.filter(
      (p): p is string => typeof p === 'string' && p.length > 0 && !mediaUrls.value[p]
    )
    if (missing.length === 0) return

    const signed = await exerciseStorageRepository.createSignedUrls(missing)
    if (signed.size > 0) {
      const next = { ...mediaUrls.value }
      for (const [path, url] of signed.entries()) {
        next[path] = url
      }
      mediaUrls.value = next
    }
  }

  async function loadOverview(force = false): Promise<void> {
    if (loadPromise && !force) return loadPromise

    const familyId = householdStore.family?.id
    if (!familyId) return

    loadPromise = (async () => {
      loading.value = true
      error.value = null
      try {
        const [fetchedCategories, fetchedExercises, fetchedPlans] = await Promise.all([
          exerciseCategoryRepository.listCategories(familyId),
          exerciseRepository.listExercises(familyId),
          workoutPlanRepository.listPlans(familyId)
        ])

        categories.value = fetchedCategories
        exercises.value = fetchedExercises
        plans.value = fetchedPlans
        loaded.value = true

        void hydrateMediaUrls(fetchedExercises.map((e) => e.mediaPath))
      } catch (err) {
        error.value = toErrorMessage(err, 'Gagal memuat data modul workout.')
        loaded.value = false
      } finally {
        loading.value = false
        loadPromise = null
      }
    })()

    return loadPromise
  }

  async function createCategory(name: string): Promise<ExerciseCategory> {
    const familyId = requireFamilyId()
    const created = await exerciseCategoryRepository.createCategory(
      familyId,
      name,
      categories.value.length
    )
    categories.value = [...categories.value, created].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'id')
    )
    return created
  }

  async function renameCategory(categoryId: string, name: string): Promise<ExerciseCategory> {
    const familyId = requireFamilyId()
    const updated = await exerciseCategoryRepository.renameCategory(familyId, categoryId, name)
    categories.value = categories.value
      .map((cat) => (cat.id === categoryId ? updated : cat))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'id'))
    return updated
  }

  async function deleteCategory(categoryId: string): Promise<void> {
    const familyId = requireFamilyId()
    await exerciseCategoryRepository.deleteCategory(familyId, categoryId)
    categories.value = categories.value.filter((cat) => cat.id !== categoryId)
    exercises.value = exercises.value.map((ex) =>
      ex.categoryId === categoryId ? { ...ex, categoryId: null } : ex
    )
  }

  async function saveExercise(
    input: ExerciseInput,
    options: { imageFile?: File | null; removeExistingMedia?: boolean } = {}
  ): Promise<Exercise> {
    const familyId = requireFamilyId()
    const validationError = validateExerciseInput(input)
    if (validationError) {
      throw new Error(validationError)
    }

    const existing = input.id ? exercises.value.find((e) => e.id === input.id) ?? null : null
    const previousMediaPath = existing?.mediaPath ?? null

    let saved: Exercise
    let uploadedMediaPath: string | null = null

    if (input.id) {
      let nextMediaPath = options.removeExistingMedia ? null : input.mediaPath

      if (options.imageFile) {
        const prepared = await prepareExerciseImageUpload(options.imageFile)
        uploadedMediaPath = await exerciseStorageRepository.uploadExerciseMedia(
          familyId,
          input.id,
          prepared
        )
        nextMediaPath = uploadedMediaPath
      }

      try {
        saved = await exerciseRepository.updateExercise(familyId, input.id, {
          ...input,
          mediaPath: nextMediaPath
        })
      } catch (err) {
        if (uploadedMediaPath) {
          void exerciseStorageRepository.removeObjects([uploadedMediaPath]).catch(() => undefined)
        }
        throw err
      }

      if (previousMediaPath && previousMediaPath !== saved.mediaPath) {
        void exerciseStorageRepository.removeObjects([previousMediaPath]).catch(() => undefined)
      }
    } else {
      saved = await exerciseRepository.createExercise(familyId, {
        ...input,
        mediaPath: null
      })

      if (options.imageFile) {
        const prepared = await prepareExerciseImageUpload(options.imageFile)
        uploadedMediaPath = await exerciseStorageRepository.uploadExerciseMedia(
          familyId,
          saved.id,
          prepared
        )

        try {
          saved = await exerciseRepository.updateExercise(familyId, saved.id, {
            ...input,
            mediaPath: uploadedMediaPath
          })
        } catch (err) {
          void exerciseStorageRepository.removeObjects([uploadedMediaPath]).catch(() => undefined)
          throw err
        }
      }
    }

    const existsInList = exercises.value.some((e) => e.id === saved.id)
    exercises.value = (
      existsInList
        ? exercises.value.map((e) => (e.id === saved.id ? saved : e))
        : [...exercises.value, saved]
    ).sort((a, b) => a.name.localeCompare(b.name, 'id'))

    if (saved.mediaPath) {
      void hydrateMediaUrls([saved.mediaPath])
    }

    return saved
  }

  async function saveManyExercises(inputs: ExerciseInput[]): Promise<Exercise[]> {
    const familyId = requireFamilyId()
    if (inputs.length === 0) return []

    const byLowerName = new Map<string, Exercise>()
    for (const ex of exercises.value) {
      byLowerName.set(ex.name.trim().toLowerCase(), ex)
    }

    const toCreate: ExerciseInput[] = []
    const seenNewLower = new Set<string>()

    for (const input of inputs) {
      const err = validateExerciseInput(input)
      if (err) {
        throw new Error(err)
      }
      const key = input.name.trim().toLowerCase()
      if (!byLowerName.has(key) && !seenNewLower.has(key)) {
        seenNewLower.add(key)
        toCreate.push(input)
      }
    }

    if (toCreate.length > 0) {
      const created = await exerciseRepository.createManyExercises(familyId, toCreate)
      for (const ex of created) {
        byLowerName.set(ex.name.trim().toLowerCase(), ex)
      }
      exercises.value = [...exercises.value, ...created].sort((a, b) =>
        a.name.localeCompare(b.name, 'id')
      )
    }

    return inputs
      .map((input) => byLowerName.get(input.name.trim().toLowerCase()))
      .filter((ex): ex is Exercise => ex !== undefined)
  }

  async function deleteExercise(exerciseId: string): Promise<void> {
    const familyId = requireFamilyId()
    const target = exercises.value.find((e) => e.id === exerciseId) ?? null

    await exerciseRepository.deleteExercise(familyId, exerciseId)
    exercises.value = exercises.value.filter((e) => e.id !== exerciseId)

    if (target?.mediaPath) {
      void exerciseStorageRepository.removeObjects([target.mediaPath]).catch(() => undefined)
    }
  }

  async function getPlanDetail(planId: string): Promise<WorkoutPlanDetail | null> {
    const familyId = requireFamilyId()
    return workoutPlanRepository.getPlanDetail(familyId, planId)
  }

  async function savePlan(input: SaveWorkoutPlanInput): Promise<string> {
    const familyId = requireFamilyId()
    const validationError = validateWorkoutPlanInput(input)
    if (validationError) {
      throw new Error(validationError)
    }

    const planId = await workoutPlanRepository.savePlan(familyId, input)
    plans.value = await workoutPlanRepository.listPlans(familyId)
    return planId
  }

  async function togglePlanActive(planId: string, isActive: boolean): Promise<void> {
    const familyId = requireFamilyId()
    await workoutPlanRepository.togglePlanActive(familyId, planId, isActive)
    plans.value = plans.value.map((p) => (p.id === planId ? { ...p, isActive } : p))
  }

  async function deletePlan(planId: string): Promise<void> {
    const familyId = requireFamilyId()
    await workoutPlanRepository.deletePlan(familyId, planId)
    plans.value = plans.value.filter((p) => p.id !== planId)
  }

  function reset(): void {
    categories.value = []
    exercises.value = []
    plans.value = []
    mediaUrls.value = {}
    loaded.value = false
    loading.value = false
    error.value = null
  }

  return {
    categories,
    exercises,
    plans,
    mediaUrls,
    loaded,
    loading,
    error,
    activePlansCount,
    loadOverview,
    createCategory,
    renameCategory,
    deleteCategory,
    saveExercise,
    saveManyExercises,
    deleteExercise,
    getPlanDetail,
    savePlan,
    togglePlanActive,
    deletePlan,
    reset
  }
})
