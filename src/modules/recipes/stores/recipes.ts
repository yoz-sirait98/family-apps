import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { recipeCategoryRepository } from '@/modules/recipes/repositories/recipeCategoryRepository'
import { recipeRepository } from '@/modules/recipes/repositories/recipeRepository'
import { recipeStorageRepository } from '@/modules/recipes/repositories/recipeStorageRepository'
import { recipeService } from '@/modules/recipes/services/recipeService'
import type {
  CreateRecipeCategoryInput,
  RecipeCategory,
  RecipeDetail,
  RecipeSummary,
  SaveRecipeResult,
  SaveRecipeWithMediaInput,
  UpdateRecipeCategoryInput
} from '@/modules/recipes/types/recipe'

interface SignedUrlEntry {
  url: string
  expiresAt: number
}

const SIGNED_URL_TTL_SECONDS = 3600
const SIGNED_URL_REFRESH_BUFFER_MS = 5 * 60 * 1000

function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

export const useRecipesStore = defineStore('recipes', () => {
  const householdStore = useHouseholdStore()

  const recipes = ref<RecipeSummary[]>([])
  const categories = ref<RecipeCategory[]>([])
  const signedUrls = ref<Record<string, SignedUrlEntry>>({})
  const loadedFamilyId = ref<string | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let loadPromise: Promise<void> | null = null

  const loaded = computed(() => loadedFamilyId.value !== null && loadedFamilyId.value === householdStore.family?.id)
  const favoriteCount = computed(() => recipes.value.filter((item) => item.isFavorite).length)

  const categoryMap = computed(() => {
    const map = new Map<string, RecipeCategory>()
    for (const category of categories.value) {
      map.set(category.id, category)
    }
    return map
  })

  function reset(): void {
    recipes.value = []
    categories.value = []
    signedUrls.value = {}
    loadedFamilyId.value = null
    loading.value = false
    error.value = null
    loadPromise = null
  }

  // Bersihkan data modul secara otomatis saat sesi keluar atau keluarga berganti.
  watch(
    () => householdStore.family?.id ?? null,
    (nextFamilyId, prevFamilyId) => {
      if (!nextFamilyId || (prevFamilyId && nextFamilyId !== prevFamilyId)) {
        reset()
      }
    }
  )

  function getCoverUrl(path: string | null | undefined): string | null {
    if (!path) return null
    const entry = signedUrls.value[path]
    if (!entry) return null
    if (entry.expiresAt <= Date.now()) return null
    return entry.url
  }

  async function ensureSignedUrls(paths: Array<string | null | undefined>): Promise<void> {
    const now = Date.now()
    const needed = paths.filter((p): p is string => {
      if (!p) return false
      const existing = signedUrls.value[p]
      return !existing || existing.expiresAt - now < SIGNED_URL_REFRESH_BUFFER_MS
    })

    if (needed.length === 0) return

    try {
      const urlMap = await recipeStorageRepository.createSignedUrls(needed, SIGNED_URL_TTL_SECONDS)
      if (urlMap.size === 0) return

      const expiresAt = Date.now() + SIGNED_URL_TTL_SECONDS * 1000
      const nextEntries: Record<string, SignedUrlEntry> = { ...signedUrls.value }
      urlMap.forEach((url, path) => {
        nextEntries[path] = { url, expiresAt }
      })
      signedUrls.value = nextEntries
    } catch {
      // Gagal membuat signed URL tidak boleh memblokir tampilan teks resep.
    }
  }

  async function loadOverview(force = false): Promise<void> {
    const familyId = householdStore.family?.id ?? null
    if (!familyId) {
      reset()
      return
    }

    if (!force && loadedFamilyId.value === familyId) {
      return
    }

    if (loadPromise && !force) {
      return loadPromise
    }

    loadPromise = (async () => {
      loading.value = true
      error.value = null
      try {
        const [fetchedRecipes, fetchedCategories] = await Promise.all([
          recipeRepository.listRecipes(familyId),
          recipeCategoryRepository.listCategories(familyId)
        ])

        recipes.value = fetchedRecipes
        categories.value = fetchedCategories
        loadedFamilyId.value = familyId

        await ensureSignedUrls(fetchedRecipes.map((item) => item.coverImagePath))
      } catch (err) {
        error.value = toErrorMessage(err, 'Gagal memuat koleksi resep.')
        loadedFamilyId.value = null
      } finally {
        loading.value = false
        loadPromise = null
      }
    })()

    return loadPromise
  }

  async function fetchRecipeDetail(recipeId: string): Promise<RecipeDetail | null> {
    const detail = await recipeRepository.getRecipeById(recipeId)
    if (detail) {
      await ensureSignedUrls([detail.coverImagePath, ...detail.steps.map((s) => s.imagePath)])
    }
    return detail
  }

  async function saveRecipe(input: SaveRecipeWithMediaInput): Promise<SaveRecipeResult> {
    const familyId = householdStore.family?.id
    if (!familyId) {
      throw new Error('Profil keluarga belum tersedia.')
    }

    const result = await recipeService.saveRecipeWithMedia(familyId, input)
    await loadOverview(true)
    return result
  }

  async function toggleFavorite(recipeId: string, nextValue?: boolean): Promise<boolean> {
    const target = recipes.value.find((item) => item.id === recipeId)
    const desired = typeof nextValue === 'boolean' ? nextValue : !(target?.isFavorite ?? false)

    const updated = await recipeRepository.setFavorite(recipeId, desired)
    recipes.value = recipes.value.map((item) =>
      item.id === recipeId
        ? { ...item, isFavorite: updated.isFavorite, updatedAt: updated.updatedAt }
        : item
    )
    return updated.isFavorite
  }

  async function removeRecipe(target: Pick<RecipeDetail, 'id' | 'coverImagePath'> & { steps?: Array<{ imagePath: string | null }> }): Promise<void> {
    await recipeService.deleteRecipeWithMedia(target)
    recipes.value = recipes.value.filter((item) => item.id !== target.id)
    if (target.coverImagePath && signedUrls.value[target.coverImagePath]) {
      const next = { ...signedUrls.value }
      delete next[target.coverImagePath]
      signedUrls.value = next
    }
  }

  async function addCategory(input: CreateRecipeCategoryInput): Promise<RecipeCategory> {
    const familyId = householdStore.family?.id
    if (!familyId) {
      throw new Error('Profil keluarga belum tersedia.')
    }

    const created = await recipeCategoryRepository.createCategory(familyId, {
      name: input.name,
      sortOrder: input.sortOrder ?? categories.value.length
    })
    categories.value = [...categories.value, created].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })
    )
    return created
  }

  async function renameCategory(categoryId: string, input: UpdateRecipeCategoryInput): Promise<RecipeCategory> {
    const updated = await recipeCategoryRepository.updateCategory(categoryId, input)
    categories.value = categories.value
      .map((item) => (item.id === categoryId ? updated : item))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }))
    return updated
  }

  async function removeCategory(categoryId: string): Promise<void> {
    await recipeCategoryRepository.deleteCategory(categoryId)
    categories.value = categories.value.filter((item) => item.id !== categoryId)
    recipes.value = recipes.value.map((item) =>
      item.categoryId === categoryId ? { ...item, categoryId: null } : item
    )
  }

  function categoryNameOf(categoryId: string | null): string | null {
    if (!categoryId) return null
    return categoryMap.value.get(categoryId)?.name ?? null
  }

  return {
    recipes,
    categories,
    loaded,
    loading,
    error,
    favoriteCount,
    getCoverUrl,
    ensureSignedUrls,
    loadOverview,
    fetchRecipeDetail,
    saveRecipe,
    toggleFavorite,
    removeRecipe,
    addCategory,
    renameCategory,
    removeCategory,
    categoryNameOf,
    reset
  }
})
