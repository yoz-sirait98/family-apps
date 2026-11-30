import { describe, expect, it } from 'vitest'
import {
  buildIngredientsClipboardText,
  formatKitchenNumber,
  isApproximateUnit,
  isPresetRecipeUnit,
  normalizeKnownUnit,
  parseBulkIngredientsText,
  parseBulkStepsText,
  scaleIngredientQuantity
} from '../services/recipeKitchenService'

describe('recipeKitchenService', () => {
  it('menormalisasi singkatan satuan dapur umum ke satuan standar', () => {
    expect(normalizeKnownUnit('gr')).toBe('gram')
    expect(normalizeKnownUnit('g.')).toBe('gram')
    expect(normalizeKnownUnit('sendok makan')).toBe('sdm')
    expect(normalizeKnownUnit('tbsp')).toBe('sdm')
    expect(normalizeKnownUnit('sachet')).toBe('bungkus')
    expect(normalizeKnownUnit('Secukupnya')).toBe('secukupnya')
    expect(normalizeKnownUnit('loyang kecil')).toBe('loyang kecil')

    expect(isPresetRecipeUnit('sdm')).toBe(true)
    expect(isPresetRecipeUnit('loyang kecil')).toBe(false)
    expect(isApproximateUnit('secukupnya')).toBe(true)
    expect(isApproximateUnit('gram')).toBe(false)
  })

  it('memformat dan mengalikan takaran bahan secara presisi tanpa galat desimal', () => {
    expect(scaleIngredientQuantity(0.1, 3)).toBe(0.3)
    expect(scaleIngredientQuantity(250, 1.5)).toBe(375)
    expect(scaleIngredientQuantity(null, 2)).toBeNull()

    expect(formatKitchenNumber(1.5)).toBe('1,5')
    expect(formatKitchenNumber(500)).toBe('500')

    const text = buildIngredientsClipboardText({
      title: 'Soto Ayam Kampung',
      servings: 4,
      scaleFactor: 1.5,
      ingredients: [
        {
          id: 'i1',
          familyId: 'f1',
          recipeId: 'r1',
          ingredientName: 'Daging ayam',
          quantity: 500,
          unit: 'gram',
          notes: 'potong 8',
          sortOrder: 0,
          createdAt: '2026-01-01T00:00:00Z'
        },
        {
          id: 'i2',
          familyId: 'f1',
          recipeId: 'r1',
          ingredientName: 'Garam',
          quantity: null,
          unit: 'secukupnya',
          notes: null,
          sortOrder: 1,
          createdAt: '2026-01-01T00:00:00Z'
        }
      ]
    })

    expect(text).toBe(
      ['Bahan Soto Ayam Kampung (6 porsi)', '- 750 gram Daging ayam (potong 8)', '- Garam, secukupnya'].join('\n')
    )
  })

  it('mengurai daftar bahan dan langkah memasak yang ditempel dari teks biasa', () => {
    const rawIngredients = [
      '- 500 gr daging ayam kampung, potong 8 bagian',
      '1 1/2 sdm kecap manis',
      '½ sdt merica bubuk',
      'Bawang putih 4 siung (cincang halus)',
      'Garam secukupnya'
    ].join('\n')

    expect(parseBulkIngredientsText(rawIngredients)).toEqual([
      {
        ingredientName: 'daging ayam kampung',
        quantityText: '500',
        unit: 'gram',
        notes: 'potong 8 bagian'
      },
      {
        ingredientName: 'kecap manis',
        quantityText: '1.5',
        unit: 'sdm',
        notes: ''
      },
      {
        ingredientName: 'merica bubuk',
        quantityText: '0.5',
        unit: 'sdt',
        notes: ''
      },
      {
        ingredientName: 'Bawang putih',
        quantityText: '4',
        unit: 'siung',
        notes: 'cincang halus'
      },
      {
        ingredientName: 'Garam',
        quantityText: '',
        unit: 'secukupnya',
        notes: ''
      }
    ])

    const rawSteps = [
      '1. Rebus ayam hingga kaldu bening keluar.',
      'Langkah 2: Tumis bawang putih sampai harum.',
      '- Masukkan bumbu tumis ke dalam rebusan.'
    ].join('\n')

    expect(parseBulkStepsText(rawSteps)).toEqual([
      'Rebus ayam hingga kaldu bening keluar.',
      'Tumis bawang putih sampai harum.',
      'Masukkan bumbu tumis ke dalam rebusan.'
    ])
  })
})
