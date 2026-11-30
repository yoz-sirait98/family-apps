import { getSupabase } from '@/lib/supabase'
import { mapRecipeRepositoryError, runRecipeQuery } from './recipeErrorMapper'
import type {
  RecipeDetail,
  RecipeDifficulty,
  RecipeIngredient,
  RecipeStep,
  RecipeSummary,
  SaveRecipeInput
} from '@/modules/recipes/types/recipe'

interface RecipeBaseRow {
  id: string
  family_id: string
  category_id: string | null
  title: string
  description: string | null
  servings: number | string | null
  preparation_minutes: number | null
  cooking_minutes: number | null
  difficulty: string
  cover_image_path: string | null
  source_name: string | null
  notes: string | null
  is_favorite: boolean
  is_archived: boolean
  created_at: string
  updated_at: string
}

interface RecipeSummaryRow extends RecipeBaseRow {
  recipe_ingredients?: Array<{ ingredient_name: string }> | null
}

interface RecipeIngredientRow {
  id: string
  family_id?: string
  recipe_id: string
  ingredient_name: string
  quantity: number | string | null
  unit: string | null
  notes: string | null
  sort_order: number
  created_at: string
}

interface RecipeStepRow {
  id: string
  family_id?: string
  recipe_id: string
  instruction: string
  image_path: string | null
  sort_order: number
  created_at: string
}

interface RecipeDetailRow extends RecipeBaseRow {
  recipe_ingredients?: RecipeIngredientRow[] | null
  recipe_steps?: RecipeStepRow[] | null
}

const RECIPE_BASE_COLUMNS =
  'id, family_id, category_id, title, description, servings, preparation_minutes, cooking_minutes, difficulty, cover_image_path, source_name, notes, is_favorite, is_archived, created_at, updated_at'

const RECIPE_LIST_SELECT = `${RECIPE_BASE_COLUMNS}, recipe_ingredients(ingredient_name)`

const RECIPE_DETAIL_SELECT = `${RECIPE_BASE_COLUMNS}, recipe_ingredients(id, family_id, recipe_id, ingredient_name, quantity, unit, notes, sort_order, created_at), recipe_steps(id, family_id, recipe_id, instruction, image_path, sort_order, created_at)`

function parseNumeric(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(num) ? num : null
}

function normalizeDifficulty(value: string): RecipeDifficulty {
  if (value === 'medium' || value === 'hard') return value
  return 'easy'
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function mapSummaryRow(row: RecipeSummaryRow): RecipeSummary {
  const ingredientNames = (row.recipe_ingredients ?? [])
    .map((item) => item.ingredient_name.trim())
    .filter((name) => name.length > 0)

  return {
    id: row.id,
    familyId: row.family_id,
    categoryId: row.category_id,
    title: row.title,
    description: row.description,
    servings: parseNumeric(row.servings),
    preparationMinutes: row.preparation_minutes,
    cookingMinutes: row.cooking_minutes,
    difficulty: normalizeDifficulty(row.difficulty),
    coverImagePath: row.cover_image_path,
    sourceName: row.source_name,
    notes: row.notes,
    isFavorite: row.is_favorite,
    isArchived: row.is_archived,
    ingredientNames,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapIngredientRow(row: RecipeIngredientRow, fallbackFamilyId: string): RecipeIngredient {
  return {
    id: row.id,
    familyId: row.family_id ?? fallbackFamilyId,
    recipeId: row.recipe_id,
    ingredientName: row.ingredient_name,
    quantity: parseNumeric(row.quantity),
    unit: row.unit,
    notes: row.notes,
    sortOrder: row.sort_order,
    createdAt: row.created_at
  }
}

function mapStepRow(row: RecipeStepRow, fallbackFamilyId: string): RecipeStep {
  return {
    id: row.id,
    familyId: row.family_id ?? fallbackFamilyId,
    recipeId: row.recipe_id,
    instruction: row.instruction,
    imagePath: row.image_path,
    sortOrder: row.sort_order,
    createdAt: row.created_at
  }
}

function mapDetailRow(row: RecipeDetailRow): RecipeDetail {
  const ingredients = [...(row.recipe_ingredients ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item) => mapIngredientRow(item, row.family_id))

  const steps = [...(row.recipe_steps ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((step) => mapStepRow(step, row.family_id))

  return {
    id: row.id,
    familyId: row.family_id,
    categoryId: row.category_id,
    title: row.title,
    description: row.description,
    servings: parseNumeric(row.servings),
    preparationMinutes: row.preparation_minutes,
    cookingMinutes: row.cooking_minutes,
    difficulty: normalizeDifficulty(row.difficulty),
    coverImagePath: row.cover_image_path,
    sourceName: row.source_name,
    notes: row.notes,
    isFavorite: row.is_favorite,
    isArchived: row.is_archived,
    ingredients,
    steps,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export const recipeRepository = {
  async listRecipes(familyId: string): Promise<RecipeSummary[]> {
    const { data, error } = await runRecipeQuery(
      () =>
        getSupabase()
          .from('recipes')
          .select(RECIPE_LIST_SELECT)
          .eq('family_id', familyId)
          .eq('is_archived', false)
          .order('created_at', { ascending: false }),
      'Gagal memuat daftar resep.'
    )

    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal memuat daftar resep.')
    }

    return ((data ?? []) as RecipeSummaryRow[]).map(mapSummaryRow)
  },

  async getRecipeById(recipeId: string): Promise<RecipeDetail | null> {
    const { data, error } = await runRecipeQuery(
      () => getSupabase().from('recipes').select(RECIPE_DETAIL_SELECT).eq('id', recipeId).maybeSingle(),
      'Gagal memuat detail resep.'
    )

    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal memuat detail resep.')
    }

    return data ? mapDetailRow(data as RecipeDetailRow) : null
  },

  async saveRecipe(familyId: string, input: SaveRecipeInput): Promise<string> {
    const rpcPayload = {
      p_family_id: familyId,
      p_recipe_id: input.recipeId ?? null,
      p_category_id: input.categoryId ?? null,
      p_title: input.title.trim(),
      p_description: normalizeOptionalText(input.description),
      p_servings: input.servings ?? null,
      p_preparation_minutes: input.preparationMinutes ?? null,
      p_cooking_minutes: input.cookingMinutes ?? null,
      p_difficulty: input.difficulty,
      p_cover_image_path: normalizeOptionalText(input.coverImagePath),
      p_source_name: normalizeOptionalText(input.sourceName),
      p_notes: normalizeOptionalText(input.notes),
      p_is_favorite: Boolean(input.isFavorite),
      p_ingredients: input.ingredients.map((item) => ({
        ingredient_name: item.ingredientName.trim(),
        quantity: item.quantity ?? null,
        unit: normalizeOptionalText(item.unit),
        notes: normalizeOptionalText(item.notes)
      })),
      p_steps: input.steps.map((step) => ({
        instruction: step.instruction.trim(),
        image_path: normalizeOptionalText(step.imagePath)
      }))
    }

    const { data, error } = await runRecipeQuery(
      () => getSupabase().rpc('save_recipe', rpcPayload),
      'Gagal menyimpan resep.'
    )

    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal menyimpan resep.')
    }

    if (typeof data !== 'string' || !data) {
      throw new Error('Server tidak mengembalikan identitas resep yang disimpan.')
    }

    return data
  },

  async updateCoverImagePath(recipeId: string, coverImagePath: string | null): Promise<void> {
    const { error } = await runRecipeQuery(
      () =>
        getSupabase()
          .from('recipes')
          .update({ cover_image_path: coverImagePath })
          .eq('id', recipeId),
      'Gagal memperbarui foto sampul resep.'
    )

    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal memperbarui foto sampul resep.')
    }
  },

  async setFavorite(recipeId: string, isFavorite: boolean): Promise<{ isFavorite: boolean; updatedAt: string }> {
    const { data, error } = await runRecipeQuery(
      () =>
        getSupabase()
          .from('recipes')
          .update({ is_favorite: isFavorite })
          .eq('id', recipeId)
          .select('is_favorite, updated_at')
          .single(),
      'Gagal memperbarui status favorit resep.'
    )

    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal memperbarui status favorit resep.')
    }

    const row = data as { is_favorite: boolean; updated_at: string }
    return { isFavorite: row.is_favorite, updatedAt: row.updated_at }
  },

  async deleteRecipe(recipeId: string): Promise<void> {
    const { error } = await runRecipeQuery(
      () => getSupabase().from('recipes').delete().eq('id', recipeId),
      'Gagal menghapus resep.'
    )

    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal menghapus resep.')
    }
  }
}
