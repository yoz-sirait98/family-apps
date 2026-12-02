import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { usePantryStore } from '@/modules/pantry/stores/pantry'
import { mapShoppingError } from '@/modules/shopping/repositories/shoppingErrorMapper'
import { shoppingRepository } from '@/modules/shopping/repositories/shoppingRepository'
import { useShoppingStore } from '@/modules/shopping/stores/shopping'
import type { ShoppingItem, ShoppingList } from '@/modules/shopping/types/shopping'

vi.mock('@/modules/shopping/repositories/shoppingRepository', () => ({
  shoppingRepository: {
    listListsByFamily: vi.fn(),
    getListById: vi.fn(),
    listItemsByFamily: vi.fn(),
    listItemsByList: vi.fn(),
    createList: vi.fn(),
    createListWithItems: vi.fn(),
    updateList: vi.fn(),
    deleteList: vi.fn(),
    addItems: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn(),
    deleteCheckedItems: vi.fn(),
    restockToPantry: vi.fn()
  }
}))

vi.mock('@/modules/pantry/repositories/pantryRepository', () => ({
  pantryRepository: {
    listByFamily: vi.fn().mockResolvedValue([]),
    createMany: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn()
  }
}))

const FAMILY_ID = '11111111-1111-1111-1111-111111111111'

function seedFamily(): void {
  const household = useHouseholdStore()
  household.family = {
    id: FAMILY_ID,
    ownerUserId: 'user-1',
    name: 'Keluarga Harmoni',
    timezone: 'Asia/Jakarta',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
}

function makeList(overrides: Partial<ShoppingList> = {}): ShoppingList {
  return {
    id: 'list-1',
    familyId: FAMILY_ID,
    title: 'Pasar Mingguan',
    storeName: 'Pasar Modern',
    plannedFor: '2026-12-06',
    status: 'active',
    completedAt: null,
    notes: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides
  }
}

function makeItem(overrides: Partial<ShoppingItem> = {}): ShoppingItem {
  return {
    id: 'item-1',
    familyId: FAMILY_ID,
    listId: 'list-1',
    name: 'Telur ayam',
    category: 'protein',
    quantity: 10,
    unit: 'butir',
    estimatedPrice: 28000,
    assignedMemberId: null,
    sourceRecipeId: null,
    isChecked: false,
    checkedAt: null,
    restockedAt: null,
    notes: null,
    sortOrder: 0,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides
  }
}

describe('useShoppingStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    seedFamily()
  })

  it('memuat daftar dan menghitung total barang belum dibeli serta estimasi aktif', async () => {
    const active = makeList({ id: 'l-active', status: 'active' })
    const completed = makeList({
      id: 'l-done',
      status: 'completed',
      completedAt: '2026-12-02T10:00:00Z'
    })

    vi.mocked(shoppingRepository.listListsByFamily).mockResolvedValue([active, completed])
    vi.mocked(shoppingRepository.listItemsByFamily).mockResolvedValue([
      makeItem({ id: 'i-1', listId: 'l-active', estimatedPrice: 28000, isChecked: false }),
      makeItem({
        id: 'i-2',
        listId: 'l-active',
        estimatedPrice: 12000,
        isChecked: true,
        checkedAt: '2026-12-02T08:00:00Z'
      }),
      makeItem({
        id: 'i-3',
        listId: 'l-done',
        estimatedPrice: 50000,
        isChecked: true,
        checkedAt: '2026-12-02T09:00:00Z'
      })
    ])

    const store = useShoppingStore()
    await store.loadOverview()

    expect(store.loaded).toBe(true)
    expect(store.activeLists).toHaveLength(1)
    expect(store.completedLists).toHaveLength(1)
    expect(store.totalUncheckedActiveCount).toBe(1)
    expect(store.totalActiveEstimatedRp).toBe(40000)
    expect(store.hasAnyActivePricedItem).toBe(true)
  })

  it('quickAddOrCreateList menambahkan ke daftar aktif bila ada, atau membuat daftar baru bila kosong', async () => {
    const store = useShoppingStore()
    const active = makeList({ id: 'l-1', title: 'Belanja Dapur' })
    store.lists = [active]
    store.itemsByListId = { 'l-1': [makeItem({ id: 'i-1', listId: 'l-1', sortOrder: 2 })] }
    store.loaded = true

    const createdItem = makeItem({ id: 'i-2', listId: 'l-1', name: 'Susu UHT', sortOrder: 3 })
    vi.mocked(shoppingRepository.addItems).mockResolvedValue([createdItem])

    const resExisting = await store.quickAddOrCreateList({ name: 'Susu UHT', category: 'dairy' })
    expect(resExisting.createdNewList).toBe(false)
    expect(resExisting.list.id).toBe('l-1')
    expect(shoppingRepository.addItems).toHaveBeenCalledWith(
      FAMILY_ID,
      'l-1',
      [{ name: 'Susu UHT', category: 'dairy' }],
      3
    )

    // Bila tidak ada daftar aktif, buat baru lewat RPC atomik
    store.lists = []
    store.itemsByListId = {}
    const freshList = makeList({ id: 'l-new', title: 'Belanja Kebutuhan Rumah' })
    vi.mocked(shoppingRepository.createListWithItems).mockResolvedValue('l-new')
    vi.mocked(shoppingRepository.getListById).mockResolvedValue(freshList)
    vi.mocked(shoppingRepository.listItemsByList).mockResolvedValue([
      makeItem({ id: 'i-new', listId: 'l-new', name: 'Beras' })
    ])

    const resNew = await store.quickAddOrCreateList({ name: 'Beras', category: 'kering' })
    expect(resNew.createdNewList).toBe(true)
    expect(resNew.list.id).toBe('l-new')
  })

  it('restockItemsToPantry memanggil RPC, memuat ulang detail daftar, dan menyegarkan pantryStore bila aktif', async () => {
    const store = useShoppingStore()
    const pantry = usePantryStore()
    pantry.loaded = true

    const list = makeList({ id: 'l-1' })
    const restockedItem = makeItem({
      id: 'i-1',
      listId: 'l-1',
      isChecked: true,
      checkedAt: '2026-12-02T09:00:00Z',
      restockedAt: '2026-12-02T09:05:00Z'
    })

    vi.mocked(shoppingRepository.restockToPantry).mockResolvedValue(1)
    vi.mocked(shoppingRepository.getListById).mockResolvedValue(list)
    vi.mocked(shoppingRepository.listItemsByList).mockResolvedValue([restockedItem])

    const count = await store.restockItemsToPantry('l-1', [
      { shoppingItemId: 'i-1', storageLocation: 'fridge', category: 'protein', expiresAt: null }
    ])

    expect(count).toBe(1)
    expect(store.itemsForList('l-1')[0]?.restockedAt).toBe('2026-12-02T09:05:00Z')
  })

  it('memetakan kode error PostgreSQL menjadi pesan Bahasa Indonesia yang ramah', () => {
    expect(mapShoppingError({ code: '42P01' }, 'Fallback').message).toContain('010_shopping_module.sql')
    expect(mapShoppingError({ code: '42501' }, 'Fallback').message).toContain('izin')
    expect(mapShoppingError({ code: 'P0002' }, 'Fallback').message).toContain('tidak ditemukan')
  })
})
