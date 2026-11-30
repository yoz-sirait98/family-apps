import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockFrom = vi.fn()
const mockRpc = vi.fn()
const mockStorageFrom = vi.fn()

vi.mock('@/lib/supabase', () => ({
  getSupabase: () => ({
    from: mockFrom,
    rpc: mockRpc,
    storage: {
      from: mockStorageFrom
    }
  })
}))

import { recipeRepository } from '../repositories/recipeRepository'
import { buildRecipeCoverPath } from '../repositories/recipeStorageRepository'

describe('recipeRepository & storage path', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('saveRecipe memanggil RPC save_recipe dengan payload ternormalisasi', async () => {
    mockRpc.mockResolvedValue({
      data: '11111111-1111-4111-8111-111111111111',
      error: null
    })

    const savedId = await recipeRepository.saveRecipe('22222222-2222-4222-8222-222222222222', {
      title: '  Soto Ayam Rumah  ',
      description: '   ',
      categoryId: null,
      servings: 4,
      preparationMinutes: 20,
      cookingMinutes: 45,
      difficulty: 'medium',
      sourceName: ' Resep Ibu ',
      notes: '',
      isFavorite: true,
      ingredients: [
        { ingredientName: ' Ayam kampung ', quantity: 500, unit: ' gram ', notes: ' potong 8 ' }
      ],
      steps: [{ instruction: ' Rebus ayam hingga kaldu keluar. ' }]
    })

    expect(savedId).toBe('11111111-1111-4111-8111-111111111111')
    expect(mockRpc).toHaveBeenCalledWith('save_recipe', {
      p_family_id: '22222222-2222-4222-8222-222222222222',
      p_recipe_id: null,
      p_category_id: null,
      p_title: 'Soto Ayam Rumah',
      p_description: null,
      p_servings: 4,
      p_preparation_minutes: 20,
      p_cooking_minutes: 45,
      p_difficulty: 'medium',
      p_cover_image_path: null,
      p_source_name: 'Resep Ibu',
      p_notes: null,
      p_is_favorite: true,
      p_ingredients: [
        {
          ingredient_name: 'Ayam kampung',
          quantity: 500,
          unit: 'gram',
          notes: 'potong 8'
        }
      ],
      p_steps: [
        {
          instruction: 'Rebus ayam hingga kaldu keluar.',
          image_path: null
        }
      ]
    })
  })

  it('memetakan error fungsi RPC belum tersedia ke instruksi migration 003', async () => {
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: 'PGRST202',
        message: 'Could not find the function public.save_recipe'
      }
    })

    await expect(
      recipeRepository.saveRecipe('22222222-2222-4222-8222-222222222222', {
        title: 'Nasi Goreng',
        difficulty: 'easy',
        ingredients: [{ ingredientName: 'Nasi putih' }],
        steps: [{ instruction: 'Tumis bumbu lalu masukkan nasi.' }]
      })
    ).rejects.toThrow(/003_recipes_module\.sql/)
  })

  it('getRecipeById mengurutkan bahan serta langkah berdasarkan sort_order dan mengurai angka numeric', async () => {
    const mockMaybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'rec-1',
        family_id: 'fam-1',
        category_id: 'cat-1',
        title: 'Sayur Asem',
        description: 'Segar untuk makan siang',
        servings: '4.50',
        preparation_minutes: 15,
        cooking_minutes: 25,
        difficulty: 'easy',
        cover_image_path: null,
        source_name: null,
        notes: null,
        is_favorite: false,
        is_archived: false,
        created_at: '2026-02-01T00:00:00Z',
        updated_at: '2026-02-01T00:00:00Z',
        recipe_ingredients: [
          {
            id: 'ing-2',
            family_id: 'fam-1',
            recipe_id: 'rec-1',
            ingredient_name: 'Jagung manis',
            quantity: '2.000',
            unit: 'buah',
            notes: null,
            sort_order: 1,
            created_at: '2026-02-01T00:00:00Z'
          },
          {
            id: 'ing-1',
            family_id: 'fam-1',
            recipe_id: 'rec-1',
            ingredient_name: 'Labu siam',
            quantity: '150.500',
            unit: 'gram',
            notes: 'potong dadu',
            sort_order: 0,
            created_at: '2026-02-01T00:00:00Z'
          }
        ],
        recipe_steps: [
          {
            id: 'stp-2',
            family_id: 'fam-1',
            recipe_id: 'rec-1',
            instruction: 'Masukkan sayuran lunak dan koreksi rasa.',
            image_path: null,
            sort_order: 1,
            created_at: '2026-02-01T00:00:00Z'
          },
          {
            id: 'stp-1',
            family_id: 'fam-1',
            recipe_id: 'rec-1',
            instruction: 'Didihkan air bersama bumbu halus dan jagung.',
            image_path: null,
            sort_order: 0,
            created_at: '2026-02-01T00:00:00Z'
          }
        ]
      },
      error: null
    })

    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({ maybeSingle: mockMaybeSingle })
      })
    })

    const detail = await recipeRepository.getRecipeById('rec-1')
    expect(detail?.servings).toBe(4.5)
    expect(detail?.ingredients.map((i) => i.ingredientName)).toEqual(['Labu siam', 'Jagung manis'])
    expect(detail?.ingredients[0]?.quantity).toBe(150.5)
    expect(detail?.steps.map((s) => s.id)).toEqual(['stp-1', 'stp-2'])
  })

  it('setFavorite dan updateCoverImagePath tidak mengirim kolom family_id', async () => {
    const mockSingle = vi.fn().mockResolvedValue({
      data: { is_favorite: true, updated_at: '2026-02-02T00:00:00Z' },
      error: null
    })
    const mockEqUpdate = vi.fn().mockReturnValue({
      select: () => ({ single: mockSingle }),
      then: (resolve: (val: { data: null; error: null }) => unknown) =>
        Promise.resolve({ data: null, error: null }).then(resolve)
    })
    const mockUpdate = vi.fn().mockReturnValue({ eq: mockEqUpdate })

    mockFrom.mockReturnValue({ update: mockUpdate })

    await recipeRepository.setFavorite('rec-1', true)
    expect(mockUpdate).toHaveBeenNthCalledWith(1, { is_favorite: true })
    expect(mockUpdate.mock.calls[0]?.[0]).not.toHaveProperty('family_id')

    await recipeRepository.updateCoverImagePath('rec-1', null)
    expect(mockUpdate).toHaveBeenNthCalledWith(2, { cover_image_path: null })
    expect(mockUpdate.mock.calls[1]?.[0]).not.toHaveProperty('family_id')
  })

  it('buildRecipeCoverPath memvalidasi UUID family dan recipe agar selalu berformat {familyId}/{recipeId}/{file}', () => {
    const validFamily = '11111111-1111-4111-8111-111111111111'
    const validRecipe = '22222222-2222-4222-8222-222222222222'

    const path = buildRecipeCoverPath(validFamily, validRecipe, 'webp')
    expect(path.startsWith(`${validFamily}/${validRecipe}/`)).toBe(true)
    expect(path.endsWith('.webp')).toBe(true)

    expect(() => buildRecipeCoverPath('../other-family', validRecipe, 'webp')).toThrow()
    expect(() => buildRecipeCoverPath(validFamily, 'bukan-uuid', 'jpg')).toThrow()
  })
})
