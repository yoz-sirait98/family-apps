import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { useWorkoutsStore } from '@/modules/workouts/stores/workouts'
import { exerciseCategoryRepository } from '@/modules/workouts/repositories/exerciseCategoryRepository'
import { exerciseRepository } from '@/modules/workouts/repositories/exerciseRepository'
import { exerciseStorageRepository } from '@/modules/workouts/repositories/exerciseStorageRepository'
import { workoutPlanRepository } from '@/modules/workouts/repositories/workoutPlanRepository'

vi.mock('@/modules/workouts/repositories/exerciseCategoryRepository', () => ({
  exerciseCategoryRepository: {
    listCategories: vi.fn(),
    createCategory: vi.fn(),
    renameCategory: vi.fn(),
    deleteCategory: vi.fn()
  }
}))

vi.mock('@/modules/workouts/repositories/exerciseRepository', () => ({
  exerciseRepository: {
    listExercises: vi.fn(),
    getExerciseById: vi.fn(),
    createExercise: vi.fn(),
    updateExercise: vi.fn(),
    deleteExercise: vi.fn()
  }
}))

vi.mock('@/modules/workouts/repositories/exerciseStorageRepository', () => ({
  exerciseStorageRepository: {
    uploadExerciseMedia: vi.fn(),
    removeObjects: vi.fn(),
    createSignedUrls: vi.fn()
  }
}))

vi.mock('@/modules/workouts/repositories/workoutPlanRepository', () => ({
  workoutPlanRepository: {
    listPlans: vi.fn(),
    getPlanDetail: vi.fn(),
    savePlan: vi.fn(),
    togglePlanActive: vi.fn(),
    deletePlan: vi.fn()
  }
}))

describe('useWorkoutsStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()

    const household = useHouseholdStore()
    household.family = {
      id: '11111111-1111-1111-1111-111111111111',
      ownerUserId: 'user-1',
      name: 'Keluarga Uji',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
  })

  it('loads categories, exercises, and plans in loadOverview', async () => {
    vi.mocked(exerciseCategoryRepository.listCategories).mockResolvedValue([
      {
        id: 'cat-1',
        familyId: '11111111-1111-1111-1111-111111111111',
        name: 'Kekuatan',
        sortOrder: 0,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      }
    ])
    vi.mocked(exerciseRepository.listExercises).mockResolvedValue([
      {
        id: 'ex-1',
        familyId: '11111111-1111-1111-1111-111111111111',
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
      }
    ])
    vi.mocked(workoutPlanRepository.listPlans).mockResolvedValue([
      {
        id: 'plan-1',
        familyId: '11111111-1111-1111-1111-111111111111',
        memberId: null,
        name: 'Latihan Pagi',
        description: null,
        goal: 'Bugar',
        estimatedDurationMinutes: 20,
        isActive: true,
        itemCount: 1,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      }
    ])
    vi.mocked(exerciseStorageRepository.createSignedUrls).mockResolvedValue(new Map())

    const store = useWorkoutsStore()
    await store.loadOverview()

    expect(store.loaded).toBe(true)
    expect(store.categories).toHaveLength(1)
    expect(store.exercises).toHaveLength(1)
    expect(store.plans).toHaveLength(1)
    expect(store.activePlansCount).toBe(1)
  })

  it('creates an exercise and updates store list', async () => {
    vi.mocked(exerciseRepository.createExercise).mockResolvedValue({
      id: 'ex-2',
      familyId: '11111111-1111-1111-1111-111111111111',
      categoryId: null,
      name: 'Plank',
      exerciseType: 'duration',
      description: null,
      instructions: null,
      muscleGroup: 'Core',
      equipment: 'Matras',
      mediaPath: null,
      defaultDurationSeconds: 45,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    })

    const store = useWorkoutsStore()
    const created = await store.saveExercise({
      categoryId: null,
      name: 'Plank',
      exerciseType: 'duration',
      description: null,
      instructions: null,
      muscleGroup: 'Core',
      equipment: 'Matras',
      mediaPath: null,
      defaultDurationSeconds: 45
    })

    expect(created.id).toBe('ex-2')
    expect(store.exercises.map((e) => e.name)).toEqual(['Plank'])
  })

  it('saves a workout plan atomically and refreshes plan list', async () => {
    vi.mocked(workoutPlanRepository.savePlan).mockResolvedValue('plan-new')
    vi.mocked(workoutPlanRepository.listPlans).mockResolvedValue([
      {
        id: 'plan-new',
        familyId: '11111111-1111-1111-1111-111111111111',
        memberId: null,
        name: 'Program Baru',
        description: null,
        goal: null,
        estimatedDurationMinutes: 25,
        isActive: true,
        itemCount: 1,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      }
    ])

    const store = useWorkoutsStore()
    const savedId = await store.savePlan({
      memberId: null,
      name: 'Program Baru',
      description: null,
      goal: null,
      estimatedDurationMinutes: 25,
      isActive: true,
      items: [
        {
          exerciseId: 'ex-1',
          setsCount: 3,
          repsCount: 12,
          durationSeconds: null,
          restSeconds: 60,
          targetWeightKg: null,
          notes: null
        }
      ]
    })

    expect(savedId).toBe('plan-new')
    expect(store.plans).toHaveLength(1)
    expect(workoutPlanRepository.savePlan).toHaveBeenCalledTimes(1)
  })
})
