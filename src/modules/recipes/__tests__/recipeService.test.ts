import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecipeSummary } from '../types/recipe'

const mockSaveRecipe = vi.fn()
const mockUpdateCoverImagePath = vi.fn()
const mockDeleteRecipe = vi.fn()
const mockUploadRecipeCover = vi.fn()
const mockRemoveObjects = vi.fn()
const mockPrepareImage = vi.fn()

vi.mock('../repositories/recipeRepository', () => ({
  recipeRepository: {
    saveRecipe: (...args: unknown[]) => mockSaveRecipe(...args),
    updateCoverImagePath: (...args: unknown[]) => mockUpdateCoverImagePath(...args),
    deleteRecipe: (...args: unknown[]) => mockDeleteRecipe(...args)
  }
}))

vi.mock('../repositories/recipeStorageRepository', () => ({
  recipeStorageRepository: {
    uploadRecipeCover: (...args: unknown[]) => mockUploadRecipeCover(...args),
    removeObjects: (...args: unknown[]) => mockRemoveObjects(...args)
  }
}))

vi.mock('../services/imageCompressionService', () => ({
  prepareRecipeImageUpload: (...args: unknown[]) => mockPrepareImage(...args)
}))

import {
  filterAndSortRecipes,
  hasRecipeValidationErrors,
  recipeService,
  validateRecipeInput
} from '../services/recipeService'

function sampleSummary(overrides: Partial<RecipeSummary> = {}): RecipeSummary {
  return {
    id: 'rec-1',
    familyId: 'fam-1',
    categoryId: 'cat-lauk',
    title: 'Ayam Bakar Kecap',
    description: 'Manis gurih kesukaan anak',
    servings: 4,
    preparationMinutes: 20,
    cookingMinutes: 35,
    difficulty: 'medium',
    coverImagePath: null,
    sourceName: 'Resep Ibu',
    notes: null,
    isFavorite: false,
    isArchived: false,
    ingredientNames: ['Daging ayam', 'Kecap manis', 'Bawang putih'],
    createdAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-01T10:00:00Z',
    ...overrides
  }
}

describe('recipeService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('memvalidasi field wajib, angka waktu/porsi, bahan, dan langkah memasak', () => {
    const invalid = validateRecipeInput({
      title: '   ',
      servings: 0,
      preparationMinutes: -5,
      cookingMinutes: 1.5,
      difficulty: 'easy',
      ingredients: [{ ingredientName: '  ', quantity: -2 }],
      steps: [{ instruction: '' }]
    })

    expect(hasRecipeValidationErrors(invalid)).toBe(true)
    expect(invalid.title).toBeDefined()
    expect(invalid.servings).toBeDefined()
    expect(invalid.preparationMinutes).toBeDefined()
    expect(invalid.cookingMinutes).toBeDefined()
    expect(invalid.ingredientRows[0]).toBeDefined()
    expect(invalid.stepRows[0]).toBeDefined()

    const valid = validateRecipeInput({
      title: 'Telur Dadar Daun Bawang',
      servings: 2,
      preparationMinutes: 5,
      cookingMinutes: 5,
      difficulty: 'easy',
      ingredients: [{ ingredientName: 'Telur ayam', quantity: 3, unit: 'butir' }],
      steps: [{ instruction: 'Kocok telur bersama irisan daun bawang lalu goreng.' }]
    })

    expect(hasRecipeValidationErrors(valid)).toBe(false)
  })

  it('memfilter berdasarkan kata kunci bahan, kategori, favorit, kesulitan, serta mengurutkan waktu tercepat', () => {
    const items: RecipeSummary[] = [
      sampleSummary({
        id: 'r1',
        title: 'Sup Ayam Jahe',
        categoryId: 'cat-sayur',
        isFavorite: true,
        difficulty: 'easy',
        preparationMinutes: 10,
        cookingMinutes: 25,
        ingredientNames: ['Ayam', 'Jahe', 'Wortel'],
        createdAt: '2026-03-01T00:00:00Z'
      }),
      sampleSummary({
        id: 'r2',
        title: 'Tumis Kangkung',
        categoryId: null,
        isFavorite: false,
        difficulty: 'easy',
        preparationMinutes: 5,
        cookingMinutes: 5,
        ingredientNames: ['Kangkung', 'Bawang putih'],
        createdAt: '2026-03-03T00:00:00Z'
      }),
      sampleSummary({
        id: 'r3',
        title: 'Rendang Sapi',
        categoryId: 'cat-lauk',
        isFavorite: true,
        difficulty: 'hard',
        preparationMinutes: null,
        cookingMinutes: null,
        ingredientNames: ['Daging sapi', 'Santan'],
        createdAt: '2026-03-02T00:00:00Z'
      })
    ]

    const byIngredient = filterAndSortRecipes(items, {
      query: 'jahe',
      categoryFilter: 'all',
      favoritesOnly: false,
      difficultyFilter: 'all',
      sortBy: 'newest'
    })
    expect(byIngredient.map((r) => r.id)).toEqual(['r1'])

    const uncategorized = filterAndSortRecipes(items, {
      query: '',
      categoryFilter: 'uncategorized',
      favoritesOnly: false,
      difficultyFilter: 'all',
      sortBy: 'newest'
    })
    expect(uncategorized.map((r) => r.id)).toEqual(['r2'])

    const quickest = filterAndSortRecipes(items, {
      query: '',
      categoryFilter: 'all',
      favoritesOnly: false,
      difficultyFilter: 'all',
      sortBy: 'quickest'
    })
    expect(quickest.map((r) => r.id)).toEqual(['r2', 'r1', 'r3'])
  })

  it('saveRecipeWithMedia mengunggah foto baru, memperbarui cover_image_path, dan menghapus foto lama', async () => {
    const file = new File(['dummy'], 'soto.jpg', { type: 'image/jpeg' })
    mockPrepareImage.mockResolvedValue({
      blob: new Blob(['compressed'], { type: 'image/webp' }),
      contentType: 'image/webp',
      extension: 'webp'
    })
    mockSaveRecipe.mockResolvedValue('rec-99')
    mockUploadRecipeCover.mockResolvedValue('fam-1/rec-99/new.webp')
    mockUpdateCoverImagePath.mockResolvedValue(undefined)
    mockRemoveObjects.mockResolvedValue(undefined)

    const result = await recipeService.saveRecipeWithMedia('fam-1', {
      recipeId: 'rec-99',
      title: 'Soto Ayam',
      difficulty: 'easy',
      existingCoverPath: 'fam-1/rec-99/old.webp',
      newCoverFile: file,
      ingredients: [{ ingredientName: 'Ayam' }],
      steps: [{ instruction: 'Rebus ayam.' }]
    })

    expect(result).toEqual({ recipeId: 'rec-99', coverUploadError: null })
    expect(mockUpdateCoverImagePath).toHaveBeenCalledWith('rec-99', 'fam-1/rec-99/new.webp')
    expect(mockRemoveObjects).toHaveBeenCalledWith(['fam-1/rec-99/old.webp'])
  })

  it('saveRecipeWithMedia mengembalikan coverUploadError tanpa menggagalkan penyimpanan teks saat unggah Storage gagal', async () => {
    const file = new File(['dummy'], 'soto.jpg', { type: 'image/jpeg' })
    mockPrepareImage.mockResolvedValue({
      blob: new Blob(['compressed'], { type: 'image/webp' }),
      contentType: 'image/webp',
      extension: 'webp'
    })
    mockSaveRecipe.mockResolvedValue('rec-100')
    mockUploadRecipeCover.mockRejectedValue(new Error('Bucket penyimpanan foto resep belum tersedia.'))

    const result = await recipeService.saveRecipeWithMedia('fam-1', {
      title: 'Soto Betawi',
      difficulty: 'medium',
      newCoverFile: file,
      ingredients: [{ ingredientName: 'Daging sapi' }],
      steps: [{ instruction: 'Masak santan dan daging.' }]
    })

    expect(result.recipeId).toBe('rec-100')
    expect(result.coverUploadError).toContain('Data resep sudah tersimpan')
    expect(mockRemoveObjects).not.toHaveBeenCalled()
  })

  it('deleteRecipeWithMedia menghapus baris database lalu membersihkan objek Storage terkait', async () => {
    mockDeleteRecipe.mockResolvedValue(undefined)
    mockRemoveObjects.mockResolvedValue(undefined)

    await recipeService.deleteRecipeWithMedia({
      id: 'rec-5',
      coverImagePath: 'fam-1/rec-5/cover.webp',
      steps: [{ imagePath: null }, { imagePath: 'fam-1/rec-5/step-2.webp' }]
    })

    expect(mockDeleteRecipe).toHaveBeenCalledWith('rec-5')
    expect(mockRemoveObjects).toHaveBeenCalledWith([
      'fam-1/rec-5/cover.webp',
      'fam-1/rec-5/step-2.webp'
    ])
  })
})
