import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AddRecipeToShoppingModal from '../components/AddRecipeToShoppingModal.vue'
import RestockToPantryModal from '../components/RestockToPantryModal.vue'
import ShoppingItemEditModal from '../components/ShoppingItemEditModal.vue'
import ShoppingListFormModal from '../components/ShoppingListFormModal.vue'

describe('ShoppingListFormModal', () => {
  it('menolak judul kosong lalu mengirim payload bersih saat diisi', async () => {
    const wrapper = mount(ShoppingListFormModal, {
      props: { open: true, saving: false }
    })

    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Nama daftar belanja wajib diisi.')

    await wrapper.find('input[placeholder*="Pasar Mingguan"]').setValue('  Belanja Bulanan  ')
    await wrapper.find('input[placeholder*="Superindo"]').setValue('Superindo')
    await wrapper.find('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      title: 'Belanja Bulanan',
      storeName: 'Superindo',
      plannedFor: null,
      notes: null
    })
  })
})

describe('ShoppingItemEditModal', () => {
  it('memvalidasi harga tidak valid dan mengirim perubahan harga bulat Rupiah', async () => {
    const wrapper = mount(ShoppingItemEditModal, {
      props: {
        open: true,
        saving: false,
        members: [],
        item: {
          id: 'item-1',
          familyId: 'fam-1',
          listId: 'list-1',
          name: 'Telur ayam',
          category: 'protein',
          quantity: 1,
          unit: 'kg',
          estimatedPrice: null,
          assignedMemberId: null,
          sourceRecipeId: null,
          isChecked: false,
          checkedAt: null,
          restockedAt: null,
          notes: null,
          sortOrder: 0,
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z'
        }
      }
    })

    const priceInput = wrapper.find('input[placeholder*="28000"]')
    await priceInput.setValue('12.500,99')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('tanpa desimal koma')

    await priceInput.setValue('Rp 29.000')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      name: 'Telur ayam',
      category: 'protein',
      quantity: 1,
      unit: 'kg',
      estimatedPrice: 29000
    })
  })
})

describe('AddRecipeToShoppingModal & RestockToPantryModal', () => {
  it('memilih bahan resep yang belum ada di kulkas dan mengirim ke daftar terpilih', async () => {
    const wrapper = mount(AddRecipeToShoppingModal, {
      props: {
        open: true,
        recipeId: 'rec-1',
        recipeTitle: 'Sop Ayam',
        scaleFactor: 1.5,
        ingredients: [
          {
            id: 'ing-1',
            familyId: 'fam-1',
            recipeId: 'rec-1',
            ingredientName: 'Ayam kampung',
            quantity: 1,
            unit: 'ekor',
            notes: null,
            sortOrder: 0,
            createdAt: '2026-12-01T00:00:00Z'
          },
          {
            id: 'ing-2',
            familyId: 'fam-1',
            recipeId: 'rec-1',
            ingredientName: 'Wortel',
            quantity: 2,
            unit: 'buah',
            notes: null,
            sortOrder: 1,
            createdAt: '2026-12-01T00:00:00Z'
          }
        ],
        availablePantryItems: [
          {
            id: 'pan-1',
            familyId: 'fam-1',
            name: 'Wortel',
            category: 'sayur',
            storageLocation: 'fridge',
            quantity: 3,
            unit: 'buah',
            purchasedAt: '2026-12-01',
            expiresAt: null,
            expirySource: 'manual',
            condition: 'fresh',
            status: 'available',
            storageTip: null,
            notes: null,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z'
          }
        ],
        activeLists: [
          {
            id: 'list-active',
            familyId: 'fam-1',
            title: 'Pasar Pagi',
            storeName: null,
            plannedFor: null,
            status: 'active',
            completedAt: null,
            notes: null,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z'
          }
        ]
      }
    })

    expect(wrapper.text()).toContain('Ada di kulkas (3 buah)')
    await wrapper.find('form').trigger('submit')

    const emitted = wrapper.emitted('submit')?.[0]?.[0]
    expect(emitted).toEqual({
      targetListId: 'list-active',
      newListTitle: 'Belanja: Sop Ayam',
      items: [
        {
          name: 'Ayam kampung',
          category: 'protein',
          quantity: 1.5,
          unit: 'ekor',
          sourceRecipeId: 'rec-1',
          notes: null
        }
      ]
    })
  })

  it('mengirim daftar bahan belanja ke stok kulkas dengan lokasi default yang sesuai', async () => {
    const wrapper = mount(RestockToPantryModal, {
      props: {
        open: true,
        items: [
          {
            id: 's-1',
            familyId: 'fam-1',
            listId: 'list-1',
            name: 'Bayam hijau',
            category: 'sayur',
            quantity: 2,
            unit: 'ikat',
            estimatedPrice: 8000,
            assignedMemberId: null,
            sourceRecipeId: null,
            isChecked: true,
            checkedAt: '2026-12-02T01:00:00Z',
            restockedAt: null,
            notes: null,
            sortOrder: 0,
            createdAt: '2026-12-01T00:00:00Z',
            updatedAt: '2026-12-01T00:00:00Z'
          }
        ]
      }
    })

    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual([
      {
        shoppingItemId: 's-1',
        storageLocation: 'fridge',
        category: 'sayur',
        expiresAt: null
      }
    ])
  })
})
