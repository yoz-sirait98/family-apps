export type RecipeDifficulty = 'easy' | 'medium' | 'hard'

export type RecipeSortKey = 'newest' | 'updated' | 'title_asc' | 'quickest'

export type RecipeCategoryFilter = 'all' | 'uncategorized' | string

export const RECIPE_DIFFICULTIES: readonly { value: RecipeDifficulty; label: string }[] = [
  { value: 'easy', label: 'Mudah' },
  { value: 'medium', label: 'Sedang' },
  { value: 'hard', label: 'Sulit' }
] as const

export const RECIPE_DIFFICULTY_LABELS: Record<RecipeDifficulty, string> = {
  easy: 'Mudah',
  medium: 'Sedang',
  hard: 'Sulit'
}

export const RECIPE_SORT_OPTIONS: readonly { value: RecipeSortKey; label: string }[] = [
  { value: 'newest', label: 'Terbaru ditambahkan' },
  { value: 'updated', label: 'Terakhir diubah' },
  { value: 'title_asc', label: 'Nama (A sampai Z)' },
  { value: 'quickest', label: 'Waktu masak tersingkat' }
] as const

export interface RecipeCategory {
  id: string
  familyId: string
  name: string
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface RecipeIngredient {
  id: string
  familyId: string
  recipeId: string
  ingredientName: string
  quantity: number | null
  unit: string | null
  notes: string | null
  sortOrder: number
  createdAt: string
}

export interface RecipeStep {
  id: string
  familyId: string
  recipeId: string
  instruction: string
  imagePath: string | null
  sortOrder: number
  createdAt: string
}

export interface RecipeSummary {
  id: string
  familyId: string
  categoryId: string | null
  title: string
  description: string | null
  servings: number | null
  preparationMinutes: number | null
  cookingMinutes: number | null
  difficulty: RecipeDifficulty
  coverImagePath: string | null
  sourceName: string | null
  notes: string | null
  isFavorite: boolean
  isArchived: boolean
  ingredientNames: string[]
  createdAt: string
  updatedAt: string
}

export interface RecipeDetail {
  id: string
  familyId: string
  categoryId: string | null
  title: string
  description: string | null
  servings: number | null
  preparationMinutes: number | null
  cookingMinutes: number | null
  difficulty: RecipeDifficulty
  coverImagePath: string | null
  sourceName: string | null
  notes: string | null
  isFavorite: boolean
  isArchived: boolean
  ingredients: RecipeIngredient[]
  steps: RecipeStep[]
  createdAt: string
  updatedAt: string
}

export interface CreateRecipeCategoryInput {
  name: string
  sortOrder?: number | undefined
}

export interface UpdateRecipeCategoryInput {
  name: string
  sortOrder?: number | undefined
}

export interface SaveIngredientInput {
  ingredientName: string
  quantity?: number | null | undefined
  unit?: string | null | undefined
  notes?: string | null | undefined
}

export interface SaveStepInput {
  instruction: string
  imagePath?: string | null | undefined
}

export interface SaveRecipeInput {
  recipeId?: string | null | undefined
  categoryId?: string | null | undefined
  title: string
  description?: string | null | undefined
  servings?: number | null | undefined
  preparationMinutes?: number | null | undefined
  cookingMinutes?: number | null | undefined
  difficulty: RecipeDifficulty
  coverImagePath?: string | null | undefined
  sourceName?: string | null | undefined
  notes?: string | null | undefined
  isFavorite?: boolean | undefined
  ingredients: SaveIngredientInput[]
  steps: SaveStepInput[]
}

export interface SaveRecipeWithMediaInput extends SaveRecipeInput {
  newCoverFile?: File | null | undefined
  removeCover?: boolean | undefined
  existingCoverPath?: string | null | undefined
}

export interface SaveRecipeResult {
  recipeId: string
  coverUploadError: string | null
}

export interface RecipeFilterCriteria {
  query: string
  categoryFilter: RecipeCategoryFilter
  favoritesOnly: boolean
  difficultyFilter: RecipeDifficulty | 'all'
  sortBy: RecipeSortKey
}

export interface RecipeValidationErrors {
  title?: string
  servings?: string
  preparationMinutes?: string
  cookingMinutes?: string
  ingredients?: string
  steps?: string
  ingredientRows: Record<number, string>
  stepRows: Record<number, string>
}
