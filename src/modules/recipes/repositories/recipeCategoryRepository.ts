import { getSupabase } from '@/lib/supabase'
import { mapRecipeRepositoryError, runRecipeQuery } from './recipeErrorMapper'
import type {
  CreateRecipeCategoryInput,
  RecipeCategory,
  UpdateRecipeCategoryInput
} from '@/modules/recipes/types/recipe'

interface RecipeCategoryRow {
  id: string
  family_id: string
  name: string
  sort_order: number
  created_at: string
  updated_at: string
}

const CATEGORY_COLUMNS = 'id, family_id, name, sort_order, created_at, updated_at'

function mapCategoryRow(row: RecipeCategoryRow): RecipeCategory {
  return {
    id: row.id,
    familyId: row.family_id,
    name: row.name,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export const recipeCategoryRepository = {
  async listCategories(familyId: string): Promise<RecipeCategory[]> {
    const { data, error } = await runRecipeQuery(
      () =>
        getSupabase()
          .from('recipe_categories')
          .select(CATEGORY_COLUMNS)
          .eq('family_id', familyId)
          .order('sort_order', { ascending: true })
          .order('name', { ascending: true }),
      'Gagal memuat kategori resep.'
    )

    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal memuat kategori resep.')
    }

    return ((data ?? []) as RecipeCategoryRow[]).map(mapCategoryRow)
  },

  async createCategory(familyId: string, input: CreateRecipeCategoryInput): Promise<RecipeCategory> {
    const name = input.name.trim()
    if (!name) {
      throw new Error('Nama kategori wajib diisi.')
    }

    const { data, error } = await runRecipeQuery(
      () =>
        getSupabase()
          .from('recipe_categories')
          .insert({
            family_id: familyId,
            name,
            sort_order: input.sortOrder ?? 0
          })
          .select(CATEGORY_COLUMNS)
          .single(),
      'Gagal menambahkan kategori resep.'
    )

    if (error) {
      if (error.code === '23505') {
        throw new Error('Kategori dengan nama tersebut sudah ada.')
      }
      throw mapRecipeRepositoryError(error, 'Gagal menambahkan kategori resep.')
    }

    return mapCategoryRow(data as RecipeCategoryRow)
  },

  async updateCategory(categoryId: string, input: UpdateRecipeCategoryInput): Promise<RecipeCategory> {
    const name = input.name.trim()
    if (!name) {
      throw new Error('Nama kategori wajib diisi.')
    }

    const payload: { name: string; sort_order?: number } = { name }
    if (typeof input.sortOrder === 'number') {
      payload.sort_order = input.sortOrder
    }

    const { data, error } = await runRecipeQuery(
      () =>
        getSupabase()
          .from('recipe_categories')
          .update(payload)
          .eq('id', categoryId)
          .select(CATEGORY_COLUMNS)
          .single(),
      'Gagal memperbarui kategori resep.'
    )

    if (error) {
      if (error.code === '23505') {
        throw new Error('Kategori dengan nama tersebut sudah ada.')
      }
      throw mapRecipeRepositoryError(error, 'Gagal memperbarui kategori resep.')
    }

    return mapCategoryRow(data as RecipeCategoryRow)
  },

  async deleteCategory(categoryId: string): Promise<void> {
    const { error } = await runRecipeQuery(
      () => getSupabase().from('recipe_categories').delete().eq('id', categoryId),
      'Gagal menghapus kategori resep.'
    )

    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal menghapus kategori resep.')
    }
  }
}
