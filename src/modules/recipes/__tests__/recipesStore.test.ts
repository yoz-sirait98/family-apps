import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import type { RecipeCategory, RecipeSummary } from '../types/recipe'

const mockListRecipes = vi.fn()
const mockSetFavorite = vi.fn()
const mockListCategories = vi.fn()
const mockCreateCategory = vi.fn()
const mockDeleteCategory = vi.fn()
const mockCreateSignedUrls = vi.fn()

vi.mock('../repositories/recipeRepository', () => ({
  recipeRepository: {
    listRecipes: (...args: unknown[]) => mockListRecipes(...args),
    getRecipeById: vi.fn(),
    saveRecipe: vi.fn(),
    updateCoverImagePath: vi.fn(),
    setFavorite: (...args: unknown[]) => mockSetFavorite(...args),
    deleteRecipe: vi.fn()
  }
}))

vi.mock('../repositories/recipeCategoryRepository', () => ({
  recipeCategoryRepository: {
    listCategories: (...args: unknown[]) => mockListCategories(...args),
    createCategory: (...args: unknown[]) => mockCreateCategory(...args),
    updateCategory: vi.fn(),
    deleteCategory: (...args: unknown[]) => mockDeleteCategory(...args)
  }
}))

vi.mock('../repositories/recipeStorageRepository', () => ({
  recipeStorageRepository: {
    createSignedUrls: (...args: unknown[]) => mockCreateSignedUrls(...args),
    uploadRecipeCover: vi.fn(),
    removeObjects: vi.fn()
  }
}))

import { useHouseholdStore } from '@/modules/household/stores/household'
import { useRecipesStore } from '../stores/recipes'

function sampleCategory(overrides: Partial<RecipeCategory> = {}): RecipeCategory {
  return {
    id: 'cat-1',
    familyId: 'fam-1',
    name: 'Lauk Harian',
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

function sampleRecipe(overrides: Partial<RecipeSummary> = {}): RecipeSummary {
  return {
    id: 'rec-1',
    familyId: 'fam-1',
    categoryId: 'cat-1',
    title: 'Opor Ayam',
    description: null,
    servings: 6,
    preparationMinutes: 25,
    cookingMinutes: 45,
    difficulty: 'medium',
    coverImagePath: 'fam-1/rec-1/cover.webp',
    sourceName: null,
    notes: null,
    isFavorite: true,
    isArchived: false,
    ingredientNames: ['Ayam', 'Santan'],
    createdAt: '2026-01-02T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides
  }
}

describe('useRecipesStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('memuat daftar resep, kategori, dan signed URL gambar sampul', async () => {
    const household = useHouseholdStore()
    household.family = {
      id: 'fam-1',
      ownerUserId: 'user-1',
      name: 'Keluarga Satu',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }

    mockListRecipes.mockResolvedValue([sampleRecipe()])
    mockListCategories.mockResolvedValue([sampleCategory()])
    mockCreateSignedUrls.mockResolvedValue(
      new Map([['fam-1/rec-1/cover.webp', 'https://signed.example/cover.webp']])
    )

    const store = useRecipesStore()
    await store.loadOverview()

    expect(store.loaded).toBe(true)
    expect(store.favoriteCount).toBe(1)
    expect(store.categoryNameOf('cat-1')).toBe('Lauk Harian')
    expect(store.getCoverUrl('fam-1/rec-1/cover.webp')).toBe('https://signed.example/cover.webp')
  })

  it('mengosongkan categoryId pada resep saat kategori dihapus serta mereset state saat keluarga direset', async () => {
    const household = useHouseholdStore()
    household.family = {
      id: 'fam-1',
      ownerUserId: 'user-1',
      name: 'Keluarga Satu',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }

    mockListRecipes.mockResolvedValue([sampleRecipe({ categoryId: 'cat-1' })])
    mockListCategories.mockResolvedValue([sampleCategory({ id: 'cat-1' })])
    mockCreateSignedUrls.mockResolvedValue(new Map())
    mockDeleteCategory.mockResolvedValue(undefined)

    const store = useRecipesStore()
    await store.loadOverview()

    await store.removeCategory('cat-1')
    expect(store.categories).toHaveLength(0)
    expect(store.recipes[0]?.categoryId).toBeNull()

    household.reset()
    await nextTick()

    expect(store.loaded).toBe(false)
    expect(store.recipes).toHaveLength(0)
  })
})
