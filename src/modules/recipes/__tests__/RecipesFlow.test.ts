import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { RecipeCategory, RecipeDetail, RecipeSummary } from '../types/recipe'

const mockListRecipes = vi.fn()
const mockGetRecipeById = vi.fn()
const mockSaveRecipe = vi.fn()
const mockUpdateCoverImagePath = vi.fn()
const mockSetFavorite = vi.fn()
const mockDeleteRecipe = vi.fn()
const mockListCategories = vi.fn()
const mockCreateCategory = vi.fn()
const mockUpdateCategory = vi.fn()
const mockDeleteCategory = vi.fn()
const mockCreateSignedUrls = vi.fn()
const mockUploadRecipeCover = vi.fn()
const mockRemoveObjects = vi.fn()

vi.mock('../repositories/recipeRepository', () => ({
  recipeRepository: {
    listRecipes: (...args: unknown[]) => mockListRecipes(...args),
    getRecipeById: (...args: unknown[]) => mockGetRecipeById(...args),
    saveRecipe: (...args: unknown[]) => mockSaveRecipe(...args),
    updateCoverImagePath: (...args: unknown[]) => mockUpdateCoverImagePath(...args),
    setFavorite: (...args: unknown[]) => mockSetFavorite(...args),
    deleteRecipe: (...args: unknown[]) => mockDeleteRecipe(...args)
  }
}))

vi.mock('../repositories/recipeCategoryRepository', () => ({
  recipeCategoryRepository: {
    listCategories: (...args: unknown[]) => mockListCategories(...args),
    createCategory: (...args: unknown[]) => mockCreateCategory(...args),
    updateCategory: (...args: unknown[]) => mockUpdateCategory(...args),
    deleteCategory: (...args: unknown[]) => mockDeleteCategory(...args)
  }
}))

vi.mock('../repositories/recipeStorageRepository', () => ({
  recipeStorageRepository: {
    createSignedUrls: (...args: unknown[]) => mockCreateSignedUrls(...args),
    uploadRecipeCover: (...args: unknown[]) => mockUploadRecipeCover(...args),
    removeObjects: (...args: unknown[]) => mockRemoveObjects(...args)
  }
}))

import { useHouseholdStore } from '@/modules/household/stores/household'
import RecipesDashboardPage from '../pages/RecipesDashboardPage.vue'
import RecipeEditorPage from '../pages/RecipeEditorPage.vue'
import RecipeDetailPage from '../pages/RecipeDetailPage.vue'

const AppHost = {
  template: '<RouterView />'
}

describe('Recipes interactive UI flow', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()

    const household = useHouseholdStore()
    household.family = {
      id: '11111111-1111-4111-8111-111111111111',
      ownerUserId: 'user-1',
      name: 'Keluarga Harmoni',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
    household.loaded = true
  })

  it('menjalankan alur dasbor, kelola kategori, filter, buat resep, centang memasak, favorit, dan hapus resep', async () => {
    const categoriesDb: RecipeCategory[] = [
      {
        id: 'cat-1',
        familyId: '11111111-1111-4111-8111-111111111111',
        name: 'Sup & Kuah',
        sortOrder: 0,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      }
    ]

    const recipesDb: RecipeSummary[] = [
      {
        id: 'rec-1',
        familyId: '11111111-1111-4111-8111-111111111111',
        categoryId: 'cat-1',
        title: 'Sop Buntut Rumahan',
        description: 'Kuah kaldu hangat rempah pala',
        servings: 4,
        preparationMinutes: 20,
        cookingMinutes: 60,
        difficulty: 'medium',
        coverImagePath: null,
        sourceName: 'Resep Ibu',
        notes: 'Sajikan dengan emping.',
        isFavorite: true,
        isArchived: false,
        ingredientNames: ['Buntut sapi', 'Wortel', 'Pala'],
        createdAt: '2026-02-01T00:00:00Z',
        updatedAt: '2026-02-01T00:00:00Z'
      },
      {
        id: 'rec-2',
        familyId: '11111111-1111-4111-8111-111111111111',
        categoryId: null,
        title: 'Telur Ceplok Kecap',
        description: 'Lauk praktis lima menit',
        servings: 2,
        preparationMinutes: 2,
        cookingMinutes: 5,
        difficulty: 'easy',
        coverImagePath: null,
        sourceName: null,
        notes: null,
        isFavorite: false,
        isArchived: false,
        ingredientNames: ['Telur ayam', 'Kecap manis'],
        createdAt: '2026-02-02T00:00:00Z',
        updatedAt: '2026-02-02T00:00:00Z'
      }
    ]

    mockListRecipes.mockImplementation(async () => [...recipesDb])
    mockListCategories.mockImplementation(async () => [...categoriesDb])
    mockCreateSignedUrls.mockResolvedValue(new Map())
    mockCreateCategory.mockImplementation(async (_famId: string, input: { name: string }) => {
      const created: RecipeCategory = {
        id: 'cat-2',
        familyId: '11111111-1111-4111-8111-111111111111',
        name: input.name,
        sortOrder: 1,
        createdAt: '2026-02-03T00:00:00Z',
        updatedAt: '2026-02-03T00:00:00Z'
      }
      categoriesDb.push(created)
      return created
    })

    const detailRecord: RecipeDetail = {
      id: 'rec-3',
      familyId: '11111111-1111-4111-8111-111111111111',
      categoryId: 'cat-2',
      title: 'Perkedel Kentang',
      description: 'Lembut di dalam dan garing di luar',
      servings: 5,
      preparationMinutes: 15,
      cookingMinutes: 15,
      difficulty: 'easy',
      coverImagePath: null,
      sourceName: 'Dapur Nenek',
      notes: 'Jangan dibalik sebelum bagian bawah kecokelatan.',
      isFavorite: false,
      isArchived: false,
      ingredients: [
        {
          id: 'ing-31',
          familyId: '11111111-1111-4111-8111-111111111111',
          recipeId: 'rec-3',
          ingredientName: 'Kentang kupas',
          quantity: 500,
          unit: 'gram',
          notes: 'goreng lalu haluskan',
          sortOrder: 0,
          createdAt: '2026-02-03T00:00:00Z'
        }
      ],
      steps: [
        {
          id: 'stp-31',
          familyId: '11111111-1111-4111-8111-111111111111',
          recipeId: 'rec-3',
          instruction: 'Bentuk bulat pipih, celupkan ke kocokan telur, lalu goreng.',
          imagePath: null,
          sortOrder: 0,
          createdAt: '2026-02-03T00:00:00Z'
        }
      ],
      createdAt: '2026-02-03T00:00:00Z',
      updatedAt: '2026-02-03T00:00:00Z'
    }

    mockSaveRecipe.mockImplementation(async () => {
      recipesDb.unshift({
        ...detailRecord,
        ingredientNames: ['Kentang kupas']
      })
      return 'rec-3'
    })
    mockGetRecipeById.mockResolvedValue(detailRecord)
    mockSetFavorite.mockResolvedValue({ isFavorite: true, updatedAt: '2026-02-04T00:00:00Z' })
    mockDeleteRecipe.mockImplementation(async (id: string) => {
      const idx = recipesDb.findIndex((r) => r.id === id)
      if (idx >= 0) recipesDb.splice(idx, 1)
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/recipes', name: 'recipes', component: RecipesDashboardPage },
        { path: '/recipes/new', name: 'recipe-create', component: RecipeEditorPage },
        { path: '/recipes/pantry', name: 'recipes-pantry', component: { template: '<div>Kulkas</div>' } },
        { path: '/recipes/ai', name: 'recipes-ai', component: { template: '<div>AI</div>' } },
        { path: '/shopping', name: 'shopping', component: { template: '<div>Belanja</div>' } },
        { path: '/recipes/:id', name: 'recipe-detail', component: RecipeDetailPage },
        { path: '/recipes/:id/edit', name: 'recipe-edit', component: RecipeEditorPage }
      ]
    })

    await router.push('/recipes')
    await router.isReady()

    const wrapper = mount(AppHost, {
      global: { plugins: [router] }
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Koleksi Resep')
    expect(wrapper.text()).toContain('2 resep tersimpan')
    expect(wrapper.text()).toContain('Sop Buntut Rumahan')

    // Buka dan tutup panel kelola kategori
    const catToggle = wrapper.findAll('button').find((b) => b.text().includes('Kategori ('))
    await catToggle!.trigger('click')
    expect(wrapper.text()).toContain('Kelola kategori resep')
    const closeCatBtn = wrapper.find('button[aria-label="Tutup panel kategori"]')
    await closeCatBtn.trigger('click')
    expect(wrapper.text()).not.toContain('Kelola kategori resep')

    // Uji pencarian dan tombol bersihkan
    const searchInput = wrapper.find('input[type="search"]')
    await searchInput.setValue('pala')
    expect(wrapper.text()).toContain('Hasil pencarian (1)')
    const clearSearchBtn = wrapper.find('button[aria-label="Bersihkan kata pencarian"]')
    await clearSearchBtn.trigger('click')
    expect((searchInput.element as HTMLInputElement).value).toBe('')

    // Pindah ke halaman tambah resep
    await router.push('/recipes/new')
    await flushPromises()
    expect(wrapper.text()).toContain('Tambah Resep Baru')

    // Tambah kategori cepat langsung dari formulir
    const quickCatToggle = wrapper.findAll('button').find((b) => b.text().includes('Buat kategori baru'))
    await quickCatToggle!.trigger('click')
    await wrapper.find('input[placeholder*="Lauk Harian"]').setValue('Lauk Pendamping')
    const saveQuickCatBtn = wrapper.findAll('button').find((b) => b.text() === 'Tambah kategori')
    await saveQuickCatBtn!.trigger('click')
    await flushPromises()

    // Isi resep baru lalu simpan -> otomatis berpindah ke detail resep
    await wrapper.find('input[placeholder*="Soto Ayam"]').setValue('Perkedel Kentang')
    const ingInput = wrapper
      .findAll('input')
      .find((i) => i.attributes('placeholder')?.includes('Daging ayam'))
    await ingInput!.setValue('Kentang kupas')
    const stepInput = wrapper
      .findAll('textarea')
      .find((t) => t.attributes('placeholder')?.includes('Rebus ayam'))
    await stepInput!.setValue('Bentuk bulat pipih, celupkan ke kocokan telur, lalu goreng.')

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('recipe-detail')
    expect(wrapper.text()).toContain('Perkedel Kentang')
    expect(wrapper.text()).toContain('Lauk Pendamping')
    expect(wrapper.text()).toContain('500 gram')

    // Sesuaikan porsi dari 5 menjadi 6 porsi, kurangi ke 5, lalu kembalikan ke takaran asli
    const addServingBtn = wrapper.find('button[aria-label="Tambah jumlah porsi"]')
    await addServingBtn.trigger('click')
    expect(wrapper.text()).toContain('6 porsi')
    expect(wrapper.text()).toContain('600 gram')

    const minusServingBtn = wrapper.find('button[aria-label="Kurangi jumlah porsi"]')
    await minusServingBtn.trigger('click')
    expect(wrapper.text()).toContain('5 porsi')

    await addServingBtn.trigger('click')
    const resetScaleBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Kembalikan takaran asli'))
    await resetScaleBtn!.trigger('click')
    expect(wrapper.text()).toContain('500 gram')

    // Salin daftar bahan ke papan klip
    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText: writeTextMock } })
    const copyBtn = wrapper.findAll('button').find((b) => b.text().includes('Salin bahan'))
    await copyBtn!.trigger('click')
    await flushPromises()
    expect(writeTextMock).toHaveBeenCalledTimes(1)
    expect(writeTextMock.mock.calls[0]?.[0]).toContain('500 gram Kentang kupas')
    expect(wrapper.text()).toContain('Tersalin')

    // Centang bahan dan langkah saat memasak lalu bersihkan tanda
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    expect(checkboxes.length).toBeGreaterThanOrEqual(2)
    await checkboxes[0]!.trigger('change')
    expect(wrapper.text()).toContain('Bersihkan tanda')
    const resetCheckBtn = wrapper.findAll('button').find((b) => b.text().includes('Bersihkan tanda'))
    await resetCheckBtn!.trigger('click')
    expect(wrapper.text()).not.toContain('Bersihkan tanda')

    // Tandai favorit di halaman detail
    const favDetailBtn = wrapper.findAll('button').find((b) => b.text().includes('Tandai favorit'))
    await favDetailBtn!.trigger('click')
    await flushPromises()
    expect(mockSetFavorite).toHaveBeenCalledWith('rec-3', true)

    // Hapus resep lewat dialog konfirmasi -> kembali ke /recipes
    const openDeleteBtn = wrapper.findAll('button').find((b) => b.text() === 'Hapus')
    await openDeleteBtn!.trigger('click')
    await flushPromises()
    const confirmDeleteBtn = wrapper.findAll('button').find((b) => b.text() === 'Hapus resep')
    await confirmDeleteBtn!.trigger('click')
    await flushPromises()

    expect(mockDeleteRecipe).toHaveBeenCalledWith('rec-3')
    expect(router.currentRoute.value.name).toBe('recipes')
  })
})
