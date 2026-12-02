import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type {
  RestockShoppingItemInput,
  SaveShoppingItemInput,
  SaveShoppingListInput,
  ShoppingItem,
  ShoppingList,
  ShoppingListStatus
} from '../types/shopping'

const FAMILY_ID = '11111111-1111-4111-8111-111111111111'

let listsDb: ShoppingList[] = []
let itemsDb: ShoppingItem[] = []
let idSeq = 100

vi.mock('../repositories/shoppingRepository', () => ({
  shoppingRepository: {
    listListsByFamily: vi.fn(async () => [...listsDb]),
    getListById: vi.fn(async (_fam: string, id: string) => listsDb.find((l) => l.id === id) ?? null),
    listItemsByFamily: vi.fn(async () => [...itemsDb]),
    listItemsByList: vi.fn(async (_fam: string, listId: string) =>
      itemsDb.filter((i) => i.listId === listId)
    ),
    createList: vi.fn(async (_fam: string, input: SaveShoppingListInput) => {
      const created: ShoppingList = {
        id: `list-${++idSeq}`,
        familyId: FAMILY_ID,
        title: input.title,
        storeName: input.storeName ?? null,
        plannedFor: input.plannedFor ?? null,
        status: 'active',
        completedAt: null,
        notes: input.notes ?? null,
        createdAt: '2026-12-02T08:00:00Z',
        updatedAt: '2026-12-02T08:00:00Z'
      }
      listsDb = [created, ...listsDb]
      return created
    }),
    createListWithItems: vi.fn(async () => 'list-rpc'),
    updateList: vi.fn(
      async (
        _fam: string,
        listId: string,
        patch: Partial<SaveShoppingListInput> & {
          status?: ShoppingListStatus
          completedAt?: string | null
        }
      ) => {
        const existing = listsDb.find((l) => l.id === listId)
        if (!existing) throw new Error('Not found')
        const updated: ShoppingList = {
          ...existing,
          title: patch.title ?? existing.title,
          storeName: patch.storeName !== undefined ? (patch.storeName ?? null) : existing.storeName,
          plannedFor:
            patch.plannedFor !== undefined ? (patch.plannedFor ?? null) : existing.plannedFor,
          notes: patch.notes !== undefined ? (patch.notes ?? null) : existing.notes,
          status: patch.status ?? existing.status,
          completedAt:
            patch.completedAt !== undefined ? patch.completedAt : existing.completedAt
        }
        listsDb = listsDb.map((l) => (l.id === listId ? updated : l))
        return updated
      }
    ),
    deleteList: vi.fn(async (_fam: string, listId: string) => {
      listsDb = listsDb.filter((l) => l.id !== listId)
      itemsDb = itemsDb.filter((i) => i.listId !== listId)
    }),
    addItems: vi.fn(
      async (
        _fam: string,
        listId: string,
        inputs: SaveShoppingItemInput[],
        startingSort = 0
      ) => {
        const created: ShoppingItem[] = inputs.map((inp, idx) => ({
          id: `item-${++idSeq}`,
          familyId: FAMILY_ID,
          listId,
          name: inp.name,
          category: inp.category,
          quantity: inp.quantity ?? null,
          unit: inp.unit ?? null,
          estimatedPrice: inp.estimatedPrice ?? null,
          assignedMemberId: inp.assignedMemberId ?? null,
          sourceRecipeId: inp.sourceRecipeId ?? null,
          isChecked: false,
          checkedAt: null,
          restockedAt: null,
          notes: inp.notes ?? null,
          sortOrder: startingSort + idx,
          createdAt: '2026-12-02T08:05:00Z',
          updatedAt: '2026-12-02T08:05:00Z'
        }))
        itemsDb = [...itemsDb, ...created]
        return created
      }
    ),
    updateItem: vi.fn(
      async (
        _fam: string,
        itemId: string,
        patch: Partial<SaveShoppingItemInput> & {
          isChecked?: boolean
          checkedAt?: string | null
        }
      ) => {
        const existing = itemsDb.find((i) => i.id === itemId)
        if (!existing) throw new Error('Item not found')
        const updated: ShoppingItem = {
          ...existing,
          name: patch.name ?? existing.name,
          category: patch.category ?? existing.category,
          quantity: patch.quantity !== undefined ? (patch.quantity ?? null) : existing.quantity,
          unit: patch.unit !== undefined ? (patch.unit ?? null) : existing.unit,
          estimatedPrice:
            patch.estimatedPrice !== undefined
              ? (patch.estimatedPrice ?? null)
              : existing.estimatedPrice,
          isChecked: patch.isChecked ?? existing.isChecked,
          checkedAt: patch.checkedAt !== undefined ? patch.checkedAt : existing.checkedAt
        }
        itemsDb = itemsDb.map((i) => (i.id === itemId ? updated : i))
        return updated
      }
    ),
    deleteItem: vi.fn(async (_fam: string, itemId: string) => {
      itemsDb = itemsDb.filter((i) => i.id !== itemId)
    }),
    deleteCheckedItems: vi.fn(async (_fam: string, listId: string) => {
      itemsDb = itemsDb.filter((i) => !(i.listId === listId && i.isChecked))
    }),
    restockToPantry: vi.fn(async (listId: string, entries: RestockShoppingItemInput[]) => {
      const targetIds = new Set(entries.map((e) => e.shoppingItemId))
      let count = 0
      itemsDb = itemsDb.map((item) => {
        if (item.listId === listId && targetIds.has(item.id) && !item.restockedAt) {
          count += 1
          return {
            ...item,
            isChecked: true,
            checkedAt: item.checkedAt ?? '2026-12-02T09:00:00Z',
            restockedAt: '2026-12-02T09:01:00Z'
          }
        }
        return item
      })
      return count
    })
  }
}))

vi.mock('@/modules/pantry/repositories/pantryRepository', () => ({
  pantryRepository: {
    listByFamily: vi.fn(async () => []),
    createMany: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn()
  }
}))

import { useHouseholdStore } from '@/modules/household/stores/household'
import ShoppingListsPage from '../pages/ShoppingListsPage.vue'
import ShoppingListDetailPage from '../pages/ShoppingListDetailPage.vue'

const AppHost = {
  template: '<RouterView />'
}

describe('Shopping interactive UI flow', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    listsDb = []
    itemsDb = []
    idSeq = 100

    const household = useHouseholdStore()
    household.family = {
      id: FAMILY_ID,
      ownerUserId: 'user-1',
      name: 'Keluarga Harmoni',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
    household.loaded = true
  })

  it('menjalankan alur buat daftar, tambah barang & harga, tempel teks, centang lorong, restock ke kulkas, dan selesaikan daftar', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/shopping', name: 'shopping', component: ShoppingListsPage },
        { path: '/shopping/:id', name: 'shopping-detail', component: ShoppingListDetailPage },
        { path: '/recipes', name: 'recipes', component: { template: '<div>Resep</div>' } },
        { path: '/recipes/pantry', name: 'recipes-pantry', component: { template: '<div>Kulkas</div>' } },
        { path: '/recipes/ai', name: 'recipes-ai', component: { template: '<div>AI</div>' } }
      ]
    })

    await router.push('/shopping')
    await router.isReady()

    const wrapper = mount(AppHost, {
      global: { plugins: [router] }
    })
    await flushPromises()

    // Empty state tampil saat belum ada daftar
    expect(wrapper.text()).toContain('Belum ada daftar belanja aktif')

    // Buka dialog buat daftar baru lalu simpan
    await wrapper.find('button.btn-app--primary').trigger('click')
    await flushPromises()

    await wrapper.find('input[placeholder*="Pasar Mingguan"]').setValue('Pasar Sabtu')
    await wrapper.find('input[placeholder*="Superindo"]').setValue('Pasar Modern')
    await wrapper.find('dialog.shopping-dialog form').trigger('submit')
    await flushPromises()

    // Otomatis berpindah ke halaman detail daftar baru
    expect(router.currentRoute.value.name).toBe('shopping-detail')
    expect(wrapper.text()).toContain('Pasar Sabtu')

    // Tambah barang satuan dengan harga
    await wrapper.find('input[placeholder*="Ayam potong"]').setValue('Dada ayam')
    await wrapper.find('input[placeholder="1"]').setValue('1')
    await wrapper.find('input[placeholder="kg / ikat"]').setValue('kg')
    await wrapper.find('input[placeholder*="35000"]').setValue('38000')
    await wrapper.find('form.quick-form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Dada ayam')
    expect(wrapper.text()).toContain('Rp 38.000')

    // Mode tempel banyak baris
    const modeButtons = wrapper.findAll('.mode-btn')
    await modeButtons[1]!.trigger('click')
    await wrapper.find('form.bulk-form textarea').setValue('2 ikat bayam\nSabun cuci piring')
    await wrapper.find('form.bulk-form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('bayam')
    expect(wrapper.text()).toContain('Sabun cuci piring')

    // Centang Dada ayam -> muncul banner pemindahan ke Stok Kulkas
    const checkButtons = wrapper.findAll('button[role="checkbox"]')
    expect(checkButtons.length).toBeGreaterThanOrEqual(3)
    const chickenCheck = checkButtons.find((btn) =>
      btn.attributes('aria-label')?.includes('Dada ayam')
    )
    await chickenCheck!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('siap disimpan ke Stok Kulkas')

    // Pindahkan ke kulkas
    const restockBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Masukkan ke Kulkas'))
    await restockBtn!.trigger('click')
    await flushPromises()

    await wrapper.find('dialog.restock-dialog form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Sudah di kulkas')

    // Tandai daftar selesai lalu kembali ke halaman semua daftar
    const finishBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Tandai selesai'))
    await finishBtn!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Buka kembali')
  })
})
