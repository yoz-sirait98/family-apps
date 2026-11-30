import { aiService, type AiGatewayResult } from '@/services/aiService'
import { getTodayIso, type AiVisionImagePayload } from '@/modules/pantry/services/pantryService'
import type { PantryItem, SavePantryItemInput } from '@/modules/pantry/types/pantry'
import type {
  RecipeDetail,
  RecipeDifficulty,
  SaveIngredientInput,
  SaveStepInput
} from '@/modules/recipes/types/recipe'

export interface AiRecipeDraft {
  title: string
  description: string | null
  servings: number | null
  preparationMinutes: number | null
  cookingMinutes: number | null
  difficulty: RecipeDifficulty
  sourceName: string | null
  notes: string | null
  usedPantryNames: string[]
  missingIngredients: string[]
  ingredients: SaveIngredientInput[]
  steps: SaveStepInput[]
}

export interface GenerateRecipesPreferences {
  maxMinutes?: number | null
  servings?: number | null
  difficulty?: RecipeDifficulty | 'any'
  mealType?: string
  extraNotes?: string
}

export interface GenerateRecipesResponse {
  recipes: AiRecipeDraft[]
  foodSafetyNote: string | null
}

export interface ParsePantryResponse {
  items: SavePantryItemInput[]
}

export interface ImportRecipeResponse {
  recipe: AiRecipeDraft
}

/**
 * Menyimpan draf resep AI sementara di memori agar RecipeEditorPage bisa
 * langsung membuka draf untuk ditinjau & disimpan via RPC save_recipe.
 */
let pendingDraft: { draft: AiRecipeDraft; remainingToday: number | null } | null = null

export function setPendingAiRecipeDraft(
  draft: AiRecipeDraft,
  remainingToday: number | null = null
): void {
  pendingDraft = { draft, remainingToday }
}

export function consumePendingAiRecipeDraft(): {
  recipe: RecipeDetail
  remainingToday: number | null
} | null {
  if (!pendingDraft) return null
  const { draft, remainingToday } = pendingDraft
  pendingDraft = null

  const nowIso = new Date().toISOString()
  const recipe: RecipeDetail = {
    id: '',
    familyId: '',
    categoryId: null,
    title: draft.title,
    description: draft.description,
    servings: draft.servings,
    preparationMinutes: draft.preparationMinutes,
    cookingMinutes: draft.cookingMinutes,
    difficulty: draft.difficulty,
    coverImagePath: null,
    sourceName: draft.sourceName ?? 'AI Masak (Family Apps)',
    notes: draft.notes,
    isFavorite: false,
    isArchived: false,
    ingredients: draft.ingredients.map((ing, idx) => ({
      id: `ai-ing-${idx}`,
      familyId: '',
      recipeId: '',
      ingredientName: ing.ingredientName,
      quantity: ing.quantity ?? null,
      unit: ing.unit ?? null,
      notes: ing.notes ?? null,
      sortOrder: idx,
      createdAt: nowIso
    })),
    steps: draft.steps.map((step, idx) => ({
      id: `ai-step-${idx}`,
      familyId: '',
      recipeId: '',
      instruction: step.instruction,
      imagePath: null,
      sortOrder: idx,
      createdAt: nowIso
    })),
    createdAt: nowIso,
    updatedAt: nowIso
  }

  return { recipe, remainingToday }
}

export const recipeAiService = {
  async parsePantryItems(
    familyId: string,
    input: { text?: string; image?: AiVisionImagePayload | null }
  ): Promise<AiGatewayResult<ParsePantryResponse>> {
    return aiService.invoke<ParsePantryResponse>(familyId, 'pantry.parse_items', {
      text: input.text?.trim() || undefined,
      image: input.image ?? undefined,
      today: getTodayIso()
    })
  },

  async generateFromPantry(
    familyId: string,
    input: {
      pantryItems?: Pick<
        PantryItem,
        'name' | 'quantity' | 'unit' | 'expiresAt' | 'condition' | 'storageLocation'
      >[]
      preferences?: GenerateRecipesPreferences
    }
  ): Promise<AiGatewayResult<GenerateRecipesResponse>> {
    const prefs = input.preferences ?? {}
    return aiService.invoke<GenerateRecipesResponse>(familyId, 'recipes.generate_from_pantry', {
      today: getTodayIso(),
      pantryItems: input.pantryItems,
      preferences: {
        maxMinutes: prefs.maxMinutes ?? undefined,
        servings: prefs.servings ?? undefined,
        difficulty: prefs.difficulty && prefs.difficulty !== 'any' ? prefs.difficulty : undefined,
        mealType: prefs.mealType?.trim() || undefined,
        extraNotes: prefs.extraNotes?.trim() || undefined
      }
    })
  },

  async importRecipe(
    familyId: string,
    input: { rawText?: string; image?: AiVisionImagePayload | null }
  ): Promise<AiGatewayResult<ImportRecipeResponse>> {
    return aiService.invoke<ImportRecipeResponse>(familyId, 'recipes.import_recipe', {
      rawText: input.rawText?.trim() || undefined,
      image: input.image ?? undefined
    })
  }
}
