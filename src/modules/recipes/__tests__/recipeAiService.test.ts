import { describe, expect, it } from 'vitest'
import {
  consumePendingAiRecipeDraft,
  setPendingAiRecipeDraft,
  type AiRecipeDraft
} from '../services/recipeAiService'

describe('recipeAiService pending draft handoff', () => {
  it('menyimpan dan mengonsumsi draf AI satu kali saja ke bentuk RecipeDetail', () => {
    const draft: AiRecipeDraft = {
      title: 'Tumis Bayam Tahu',
      description: 'Masakan cepat dari bahan kulkas.',
      servings: 3,
      preparationMinutes: 10,
      cookingMinutes: 10,
      difficulty: 'easy',
      sourceName: null,
      notes: 'Sajikan hangat',
      usedPantryNames: ['Bayam', 'Tahu'],
      missingIngredients: [],
      ingredients: [
        { ingredientName: 'Bayam', quantity: 2, unit: 'ikat', notes: 'siangi' },
        { ingredientName: 'Tahu putih', quantity: 1, unit: 'bungkus', notes: null }
      ],
      steps: [
        { instruction: 'Tumis bawang putih hingga harum.' },
        { instruction: 'Masukkan tahu dan bayam, masak hingga layu.' }
      ]
    }

    setPendingAiRecipeDraft(draft, 45)
    const first = consumePendingAiRecipeDraft()
    expect(first).not.toBeNull()
    expect(first?.recipe.title).toBe('Tumis Bayam Tahu')
    expect(first?.recipe.sourceName).toBe('AI Masak (Family Apps)')
    expect(first?.recipe.ingredients).toHaveLength(2)
    expect(first?.recipe.steps).toHaveLength(2)
    expect(first?.remainingToday).toBe(45)

    // Pemanggilan kedua harus kosong agar tidak mengisi ulang form baru secara tidak sengaja.
    expect(consumePendingAiRecipeDraft()).toBeNull()
  })
})
