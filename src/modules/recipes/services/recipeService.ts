import { recipeRepository } from '@/modules/recipes/repositories/recipeRepository'
import {
  recipeStorageRepository,
  type PreparedRecipeImage
} from '@/modules/recipes/repositories/recipeStorageRepository'
import { prepareRecipeImageUpload } from '@/modules/recipes/services/imageCompressionService'
import type {
  RecipeDetail,
  RecipeFilterCriteria,
  RecipeSummary,
  RecipeValidationErrors,
  SaveRecipeInput,
  SaveRecipeResult,
  SaveRecipeWithMediaInput
} from '@/modules/recipes/types/recipe'

export function hasRecipeValidationErrors(errors: RecipeValidationErrors): boolean {
  return Boolean(
    errors.title ||
      errors.servings ||
      errors.preparationMinutes ||
      errors.cookingMinutes ||
      errors.ingredients ||
      errors.steps ||
      Object.keys(errors.ingredientRows).length > 0 ||
      Object.keys(errors.stepRows).length > 0
  )
}

export function validateRecipeInput(input: SaveRecipeInput): RecipeValidationErrors {
  const errors: RecipeValidationErrors = {
    ingredientRows: {},
    stepRows: {}
  }

  if (!input.title.trim()) {
    errors.title = 'Nama resep wajib diisi.'
  }

  if (input.servings !== null && input.servings !== undefined) {
    if (!Number.isFinite(input.servings) || input.servings <= 0 || input.servings > 9999) {
      errors.servings = 'Porsi harus berupa angka lebih dari 0.'
    }
  }

  if (input.preparationMinutes !== null && input.preparationMinutes !== undefined) {
    if (!Number.isInteger(input.preparationMinutes) || input.preparationMinutes < 0) {
      errors.preparationMinutes = 'Waktu persiapan harus bilangan bulat 0 menit atau lebih.'
    }
  }

  if (input.cookingMinutes !== null && input.cookingMinutes !== undefined) {
    if (!Number.isInteger(input.cookingMinutes) || input.cookingMinutes < 0) {
      errors.cookingMinutes = 'Waktu memasak harus bilangan bulat 0 menit atau lebih.'
    }
  }

  if (input.ingredients.length === 0) {
    errors.ingredients = 'Tambahkan minimal 1 bahan resep.'
  } else if (input.ingredients.length > 150) {
    errors.ingredients = 'Jumlah bahan maksimal 150 baris.'
  } else {
    input.ingredients.forEach((item, index) => {
      if (!item.ingredientName.trim()) {
        errors.ingredientRows[index] = 'Nama bahan wajib diisi.'
        return
      }
      if (item.quantity !== null && item.quantity !== undefined) {
        if (!Number.isFinite(item.quantity) || item.quantity < 0) {
          errors.ingredientRows[index] = 'Takaran bahan tidak boleh bernilai negatif.'
        }
      }
    })
  }

  if (input.steps.length === 0) {
    errors.steps = 'Tambahkan minimal 1 langkah memasak.'
  } else if (input.steps.length > 100) {
    errors.steps = 'Jumlah langkah memasak maksimal 100 urutan.'
  } else {
    input.steps.forEach((step, index) => {
      if (!step.instruction.trim()) {
        errors.stepRows[index] = 'Instruksi langkah memasak wajib diisi.'
      }
    })
  }

  return errors
}

export function totalMinutesOf(recipe: Pick<RecipeSummary, 'preparationMinutes' | 'cookingMinutes'>): number | null {
  const prep = recipe.preparationMinutes
  const cook = recipe.cookingMinutes
  if (prep === null && cook === null) return null
  return (prep ?? 0) + (cook ?? 0)
}

export function filterAndSortRecipes(
  recipes: readonly RecipeSummary[],
  criteria: RecipeFilterCriteria
): RecipeSummary[] {
  const normalizedQuery = criteria.query.trim().toLowerCase()

  const filtered = recipes.filter((recipe) => {
    if (criteria.favoritesOnly && !recipe.isFavorite) {
      return false
    }

    if (criteria.difficultyFilter !== 'all' && recipe.difficulty !== criteria.difficultyFilter) {
      return false
    }

    if (criteria.categoryFilter === 'uncategorized') {
      if (recipe.categoryId !== null) return false
    } else if (criteria.categoryFilter !== 'all') {
      if (recipe.categoryId !== criteria.categoryFilter) return false
    }

    if (!normalizedQuery) {
      return true
    }

    const inTitle = recipe.title.toLowerCase().includes(normalizedQuery)
    const inDesc = recipe.description?.toLowerCase().includes(normalizedQuery) ?? false
    const inSource = recipe.sourceName?.toLowerCase().includes(normalizedQuery) ?? false
    const inIngredients = recipe.ingredientNames.some((name) => name.toLowerCase().includes(normalizedQuery))

    return inTitle || inDesc || inSource || inIngredients
  })

  return [...filtered].sort((a, b) => {
    switch (criteria.sortBy) {
      case 'title_asc':
        return a.title.localeCompare(b.title, 'id', { sensitivity: 'base' })
      case 'updated':
        return b.updatedAt.localeCompare(a.updatedAt)
      case 'quickest': {
        const totalA = totalMinutesOf(a)
        const totalB = totalMinutesOf(b)
        if (totalA === null && totalB === null) return b.createdAt.localeCompare(a.createdAt)
        if (totalA === null) return 1
        if (totalB === null) return -1
        if (totalA !== totalB) return totalA - totalB
        return a.title.localeCompare(b.title, 'id', { sensitivity: 'base' })
      }
      case 'newest':
      default:
        return b.createdAt.localeCompare(a.createdAt)
    }
  })
}

export const recipeService = {
  validateRecipeInput,
  hasRecipeValidationErrors,
  filterAndSortRecipes,
  totalMinutesOf,

  async saveRecipeWithMedia(
    familyId: string,
    input: SaveRecipeWithMediaInput
  ): Promise<SaveRecipeResult> {
    const validation = validateRecipeInput(input)
    if (hasRecipeValidationErrors(validation)) {
      throw new Error('Periksa kembali bagian formulir resep yang belum valid.')
    }

    // Kompresi foto dijalankan sebelum tulis database agar file tidak valid langsung ditolak tanpa mengubah data.
    let preparedImage: PreparedRecipeImage | null = null
    if (input.newCoverFile) {
      preparedImage = await prepareRecipeImageUpload(input.newCoverFile)
    }

    const previousCoverPath = input.existingCoverPath ?? input.coverImagePath ?? null
    const shouldClearCover = Boolean(input.removeCover && !preparedImage)
    const initialCoverPath = shouldClearCover ? null : previousCoverPath

    const recipeId = await recipeRepository.saveRecipe(familyId, {
      ...input,
      coverImagePath: initialCoverPath
    })

    if (preparedImage) {
      let uploadedPath: string | null = null
      try {
        uploadedPath = await recipeStorageRepository.uploadRecipeCover(familyId, recipeId, preparedImage)
        await recipeRepository.updateCoverImagePath(recipeId, uploadedPath)
      } catch (err) {
        if (uploadedPath) {
          try {
            await recipeStorageRepository.removeObjects([uploadedPath])
          } catch {
            // Pembersihan best-effort bila update kolom gagal setelah objek terunggah.
          }
        }
        const uploadMessage =
          err instanceof Error ? err.message : 'Foto sampul belum berhasil diunggah.'
        return {
          recipeId,
          coverUploadError: `Data resep sudah tersimpan, tetapi foto belum terunggah: ${uploadMessage}`
        }
      }

      if (previousCoverPath && previousCoverPath !== uploadedPath) {
        try {
          await recipeStorageRepository.removeObjects([previousCoverPath])
        } catch {
          // Kegagalan hapus objek lama tidak membatalkan penyimpanan resep.
        }
      }

      return { recipeId, coverUploadError: null }
    }

    if (shouldClearCover && previousCoverPath) {
      try {
        await recipeStorageRepository.removeObjects([previousCoverPath])
      } catch {
        // Kegagalan hapus objek lama tidak membatalkan perubahan resep.
      }
    }

    return { recipeId, coverUploadError: null }
  },

  async deleteRecipeWithMedia(target: Pick<RecipeDetail, 'id' | 'coverImagePath'> & { steps?: Array<{ imagePath: string | null }> }): Promise<void> {
    const mediaPaths: string[] = []
    if (target.coverImagePath) {
      mediaPaths.push(target.coverImagePath)
    }
    if (target.steps) {
      for (const step of target.steps) {
        if (step.imagePath) {
          mediaPaths.push(step.imagePath)
        }
      }
    }

    await recipeRepository.deleteRecipe(target.id)

    if (mediaPaths.length > 0) {
      try {
        await recipeStorageRepository.removeObjects(mediaPaths)
      } catch {
        // Baris resep sudah terhapus; pembersihan objek bersifat best-effort.
      }
    }
  }
}
