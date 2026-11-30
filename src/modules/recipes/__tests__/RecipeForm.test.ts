import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import RecipeForm from '../components/RecipeForm.vue'

describe('RecipeForm', () => {
  it('menampilkan pesan validasi saat disubmit kosong lalu mengirim bahan dan langkah berurutan saat valid', async () => {
    const wrapper = mount(RecipeForm, {
      props: {
        categories: [
          {
            id: 'cat-1',
            familyId: 'fam-1',
            name: 'Sarapan',
            sortOrder: 0,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z'
          }
        ],
        existingCoverUrl: null
      }
    })

    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Nama resep wajib diisi.')

    await wrapper.find('input[placeholder*="Soto Ayam"]').setValue('Nasi Goreng Kampung')

    const addIngBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Tambah bahan'))
    expect(addIngBtn).toBeDefined()
    await addIngBtn!.trigger('click')

    const ingredientNameInputs = wrapper
      .findAll('input')
      .filter((input) => input.attributes('placeholder')?.includes('Daging ayam'))
    expect(ingredientNameInputs).toHaveLength(2)
    await ingredientNameInputs[0]!.setValue('Nasi putih dingin')
    await ingredientNameInputs[1]!.setValue('Bawang merah')

    // Geser bahan kedua ke urutan pertama dengan tombol aksesibel keyboard
    const moveUpBtn = wrapper.find('button[aria-label="Geser bahan 2 ke atas"]')
    await moveUpBtn.trigger('click')

    const stepTextareas = wrapper
      .findAll('textarea')
      .filter((area) => area.attributes('placeholder')?.includes('Rebus ayam'))
    expect(stepTextareas).toHaveLength(1)
    await stepTextareas[0]!.setValue('Tumis bawang merah hingga harum lalu masukkan nasi.')

    await wrapper.find('form').trigger('submit')

    const submitted = wrapper.emitted('submit')
    expect(submitted).toHaveLength(1)
    const payload = submitted?.[0]?.[0]
    expect(payload?.title).toBe('Nasi Goreng Kampung')
    expect(payload?.ingredients.map((i) => i.ingredientName)).toEqual([
      'Bawang merah',
      'Nasi putih dingin'
    ])
    expect(payload?.steps.map((s) => s.instruction)).toEqual([
      'Tumis bawang merah hingga harum lalu masukkan nasi.'
    ])
  })
})
