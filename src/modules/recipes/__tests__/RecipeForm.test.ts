import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { CUSTOM_UNIT_SELECT_VALUE } from '../services/recipeKitchenService'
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
    expect(wrapper.text()).toContain('Periksa kembali kolom bertanda merah sebelum menyimpan resep.')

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

  it('mendukung pilihan satuan preset, satuan kustom, serta input bertipe number', async () => {
    const wrapper = mount(RecipeForm, {
      props: {
        categories: [],
        existingCoverUrl: null
      }
    })

    await wrapper.find('input[placeholder*="Soto Ayam"]').setValue('Sayur Asem Jakarta')
    await wrapper.find('input[placeholder="15"]').setValue('20')
    await wrapper.find('input[placeholder="30"]').setValue('35')
    await wrapper.find('input[placeholder="4"]').setValue('4.5')

    const ingredientNameInput = wrapper.find('input[placeholder*="Daging ayam"]')
    await ingredientNameInput.setValue('Jagung manis')

    const quantityInput = wrapper.find('input[placeholder="500"]')
    await quantityInput.setValue('2.5')

    const unitSelects = wrapper.findAll('select')
    const firstIngredientUnitSelect = unitSelects[2]!
    await firstIngredientUnitSelect.setValue('buah')

    // Tambah bahan kedua dengan satuan khusus yang diketik sendiri
    const addIngBtn = wrapper.findAll('button').find((b) => b.text().includes('Tambah bahan'))
    await addIngBtn!.trigger('click')

    const allIngNameInputs = wrapper.findAll('[data-ingredient-name-input="true"]')
    await allIngNameInputs[1]!.setValue('Asam jawa')
    const updatedUnitSelects = wrapper.findAll('select')
    await updatedUnitSelects[3]!.setValue(CUSTOM_UNIT_SELECT_VALUE)
    await wrapper.find('input[placeholder*="loyang"]').setValue('mata asam')

    const stepTextarea = wrapper.find('textarea[placeholder*="Rebus ayam"]')
    await stepTextarea.setValue('Didihkan air bersama bumbu halus lalu masukkan jagung.')

    await wrapper.find('form').trigger('submit')

    const submitted = wrapper.emitted('submit')
    expect(submitted).toHaveLength(1)
    const payload = submitted?.[0]?.[0]
    expect(payload?.preparationMinutes).toBe(20)
    expect(payload?.cookingMinutes).toBe(35)
    expect(payload?.servings).toBe(4.5)
    expect(payload?.ingredients[0]).toMatchObject({
      ingredientName: 'Jagung manis',
      quantity: 2.5,
      unit: 'buah'
    })
    expect(payload?.ingredients[1]).toMatchObject({
      ingredientName: 'Asam jawa',
      quantity: null,
      unit: 'mata asam'
    })
  })

  it('mengurai tempel cepat daftar bahan dan langkah memasak langsung ke baris terstruktur', async () => {
    const wrapper = mount(RecipeForm, {
      props: {
        categories: [],
        existingCoverUrl: null
      }
    })

    await wrapper.find('input[placeholder*="Soto Ayam"]').setValue('Opor Ayam')

    const openBulkIngBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Tempel daftar bahan'))
    await openBulkIngBtn!.trigger('click')

    const bulkIngTextarea = wrapper.find('textarea[placeholder*="500 gr daging ayam"]')
    await bulkIngTextarea.setValue('500 gr ayam kampung, potong 8\nGaram secukupnya')
    const applyBulkIngBtn = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Masukkan ke daftar bahan')
    await applyBulkIngBtn!.trigger('click')

    const openBulkStepsBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Tempel daftar langkah'))
    await openBulkStepsBtn!.trigger('click')

    const bulkStepsTextarea = wrapper.find('textarea[placeholder*="1. Rebus ayam"]')
    await bulkStepsTextarea.setValue('1. Tumis bumbu halus.\n2. Tuang santan lalu masak hingga meresap.')
    const applyBulkStepsBtn = wrapper
      .findAll('button')
      .find((b) => b.text() === 'Masukkan ke daftar langkah')
    await applyBulkStepsBtn!.trigger('click')

    await wrapper.find('form').trigger('submit')

    const submitted = wrapper.emitted('submit')
    expect(submitted).toHaveLength(1)
    const payload = submitted?.[0]?.[0]
    expect(payload?.ingredients).toEqual([
      {
        ingredientName: 'ayam kampung',
        quantity: 500,
        unit: 'gram',
        notes: 'potong 8'
      },
      {
        ingredientName: 'Garam',
        quantity: null,
        unit: 'secukupnya',
        notes: ''
      }
    ])
    expect(payload?.steps.map((s) => s.instruction)).toEqual([
      'Tumis bumbu halus.',
      'Tuang santan lalu masak hingga meresap.'
    ])
  })

  it('menangani nilai 0, pengosongan kembali input angka, dan validasi angka tidak valid', async () => {
    const wrapper = mount(RecipeForm, {
      props: {
        categories: [],
        existingCoverUrl: null
      }
    })

    await wrapper.find('input[placeholder*="Soto Ayam"]').setValue('Sambal Matah')
    await wrapper.find('input[placeholder*="Daging ayam"]').setValue('Cabai rawit merah')
    await wrapper.find('textarea[placeholder*="Rebus ayam"]').setValue('Iris tipis lalu siram minyak kelapa panas.')

    const prepInput = wrapper.find('input[placeholder="15"]')
    const cookInput = wrapper.find('input[placeholder="30"]')
    const servingsInput = wrapper.find('input[placeholder="4"]')
    const quantityInput = wrapper.find('input[placeholder="500"]')

    await prepInput.setValue('2.5')
    await servingsInput.setValue('0')
    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Waktu persiapan harus bilangan bulat 0 menit atau lebih.')
    expect(wrapper.text()).toContain('Porsi harus berupa angka lebih dari 0.')

    await prepInput.setValue('10')
    await cookInput.setValue('0')
    await servingsInput.setValue('')
    await quantityInput.setValue('8')
    await quantityInput.setValue('')

    await wrapper.find('form').trigger('submit')

    const submitted = wrapper.emitted('submit')
    expect(submitted).toHaveLength(1)
    const payload = submitted?.[0]?.[0]
    expect(payload?.preparationMinutes).toBe(10)
    expect(payload?.cookingMinutes).toBe(0)
    expect(payload?.servings).toBeNull()
    expect(payload?.ingredients[0]?.quantity).toBeNull()
  })
})
