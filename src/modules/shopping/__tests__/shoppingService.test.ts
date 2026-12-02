import { describe, expect, it } from 'vitest'
import type { PantryItem } from '@/modules/pantry/types/pantry'
import type { RecipeIngredient } from '@/modules/recipes/types/recipe'
import {
  buildRecipeShoppingDrafts,
  canItemRestockToPantry,
  defaultPantryLocationForCategory,
  formatRupiah,
  groupShoppingItemsByCategory,
  inferShoppingCategoryFromName,
  parseBulkShoppingItems,
  parseOptionalQuantityInput,
  parseOptionalRupiahInput,
  sortShoppingLists,
  summarizeShoppingList
} from '@/modules/shopping/services/shoppingService'
import type { ShoppingItem, ShoppingList } from '@/modules/shopping/types/shopping'

function makeList(overrides: Partial<ShoppingList> = {}): ShoppingList {
  return {
    id: 'list-1',
    familyId: 'fam-1',
    title: 'Pasar Mingguan',
    storeName: 'Pasar Segar',
    plannedFor: '2026-12-05',
    status: 'active',
    completedAt: null,
    notes: null,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    ...overrides
  }
}

function makeItem(overrides: Partial<ShoppingItem> = {}): ShoppingItem {
  return {
    id: 'item-1',
    familyId: 'fam-1',
    listId: 'list-1',
    name: 'Bayam',
    category: 'sayur',
    quantity: 2,
    unit: 'ikat',
    estimatedPrice: 10000,
    assignedMemberId: null,
    sourceRecipeId: null,
    isChecked: false,
    checkedAt: null,
    restockedAt: null,
    notes: null,
    sortOrder: 0,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    ...overrides
  }
}

function makePantryItem(overrides: Partial<PantryItem> = {}): PantryItem {
  return {
    id: 'pantry-1',
    familyId: 'fam-1',
    name: 'Bawang merah',
    category: 'bumbu',
    storageLocation: 'pantry',
    quantity: 250,
    unit: 'gram',
    purchasedAt: '2026-12-01',
    expiresAt: null,
    expirySource: 'manual',
    condition: 'fresh',
    status: 'available',
    storageTip: null,
    notes: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides
  }
}

describe('shoppingService: harga Rupiah dan jumlah', () => {
  it('menerima angka bulat positif, format titik ribuan, atau kosong', () => {
    expect(parseOptionalRupiahInput(null)).toBeNull()
    expect(parseOptionalRupiahInput('   ')).toBeNull()
    expect(parseOptionalRupiahInput('25000')).toBe(25000)
    expect(parseOptionalRupiahInput('Rp 125.500')).toBe(125500)
    expect(parseOptionalRupiahInput(38000)).toBe(38000)
  })

  it('menolak nilai nol, negatif, pecahan koma, teks, atau di atas batas wajar', () => {
    expect(() => parseOptionalRupiahInput(0)).toThrow(/lebih dari Rp 0/i)
    expect(() => parseOptionalRupiahInput('-5000')).toThrow(/lebih dari Rp 0/i)
    expect(() => parseOptionalRupiahInput('12.500,50')).toThrow(/tanpa desimal koma/i)
    expect(() => parseOptionalRupiahInput('dua puluh ribu')).toThrow(/angka bulat/i)
    expect(() => parseOptionalRupiahInput('2000000000')).toThrow(/batas wajar/i)
  })

  it('memformat Rupiah tanpa desimal', () => {
    expect(formatRupiah(38000)).toBe('Rp 38.000')
    expect(formatRupiah(0)).toBe('Rp 0')
  })

  it('memvalidasi jumlah barang termasuk koma desimal', () => {
    expect(parseOptionalQuantityInput('')).toBeNull()
    expect(parseOptionalQuantityInput('1,5')).toBe(1.5)
    expect(parseOptionalQuantityInput(0.25)).toBe(0.25)
    expect(() => parseOptionalQuantityInput('0')).toThrow(/lebih dari 0/i)
    expect(() => parseOptionalQuantityInput('-2')).toThrow(/angka positif/i)
  })
})

describe('shoppingService: kategori, lorong, dan kalkulasi ringkasan', () => {
  it('menebak kategori lorong dari nama barang rumah tangga Indonesia', () => {
    expect(inferShoppingCategoryFromName('Dada ayam fillet')).toBe('protein')
    expect(inferShoppingCategoryFromName('Kangkung segar')).toBe('sayur')
    expect(inferShoppingCategoryFromName('Sabun cuci piring')).toBe('rumah_tangga')
    expect(inferShoppingCategoryFromName('Paracetamol sirup anak')).toBe('kesehatan')
    expect(inferShoppingCategoryFromName('Bawang putih')).toBe('bumbu')
    expect(inferShoppingCategoryFromName('Payung lipat')).toBe('lainnya')
  })

  it('menentukan lokasi simpan kulkas default dan kelayakan restock', () => {
    expect(defaultPantryLocationForCategory('sayur')).toBe('fridge')
    expect(defaultPantryLocationForCategory('protein')).toBe('fridge')
    expect(defaultPantryLocationForCategory('kering')).toBe('pantry')

    const uncheckedFood = makeItem({ isChecked: false, category: 'sayur' })
    const checkedFood = makeItem({ isChecked: true, checkedAt: '2026-12-02T01:00:00Z', category: 'sayur' })
    const alreadyRestocked = makeItem({
      isChecked: true,
      checkedAt: '2026-12-02T01:00:00Z',
      restockedAt: '2026-12-02T02:00:00Z',
      category: 'sayur'
    })
    const checkedHousehold = makeItem({
      isChecked: true,
      checkedAt: '2026-12-02T01:00:00Z',
      category: 'rumah_tangga'
    })

    expect(canItemRestockToPantry(uncheckedFood)).toBe(false)
    expect(canItemRestockToPantry(checkedFood)).toBe(true)
    expect(canItemRestockToPantry(alreadyRestocked)).toBe(false)
    expect(canItemRestockToPantry(checkedHousehold)).toBe(false)
  })

  it('menghitung ringkasan daftar belanja secara presisi termasuk barang tanpa harga', () => {
    const list = makeList()
    const items: ShoppingItem[] = [
      makeItem({ id: '1', category: 'sayur', estimatedPrice: 12000, isChecked: true, checkedAt: '2026-12-02T01:00:00Z' }),
      makeItem({ id: '2', category: 'rumah_tangga', estimatedPrice: 25000, isChecked: true, checkedAt: '2026-12-02T01:00:00Z' }),
      makeItem({ id: '3', category: 'protein', estimatedPrice: 40000, isChecked: false }),
      makeItem({ id: '4', category: 'bumbu', estimatedPrice: null, isChecked: false })
    ]

    const summary = summarizeShoppingList(list, items)
    expect(summary.totalItems).toBe(4)
    expect(summary.checkedItems).toBe(2)
    expect(summary.uncheckedItems).toBe(2)
    expect(summary.pricedItemsCount).toBe(3)
    expect(summary.unpricedItemsCount).toBe(1)
    expect(summary.estimatedTotalRp).toBe(77000)
    expect(summary.checkedTotalRp).toBe(37000)
    expect(summary.pendingRestockFoodCount).toBe(1)
  })

  it('mengurutkan daftar aktif lebih dulu menurut tanggal rencana dan mengelompokkan per lorong', () => {
    const completed = makeList({
      id: 'done-1',
      status: 'completed',
      completedAt: '2026-12-02T09:00:00Z'
    })
    const activeLater = makeList({ id: 'act-2', plannedFor: '2026-12-10' })
    const activeSooner = makeList({ id: 'act-1', plannedFor: '2026-12-03' })

    const sorted = sortShoppingLists([completed, activeLater, activeSooner])
    expect(sorted.map((l) => l.id)).toEqual(['act-1', 'act-2', 'done-1'])

    const groups = groupShoppingItemsByCategory([
      makeItem({ id: 'a', category: 'rumah_tangga', name: 'Tisu' }),
      makeItem({ id: 'b', category: 'sayur', name: 'Wortel' })
    ])
    expect(groups.map((g) => g.category)).toEqual(['sayur', 'rumah_tangga'])
  })

  it('memecah teks tempel banyak baris dan menebak kategori otomatis', () => {
    const parsed = parseBulkShoppingItems('- 2 kg beras\n- Telur ayam 10 butir\n- Sabun mandi')
    expect(parsed).toEqual([
      { name: 'beras', category: 'kering', quantity: 2, unit: 'kg', notes: null },
      { name: 'Telur ayam', category: 'protein', quantity: 10, unit: 'butir', notes: null },
      { name: 'Sabun mandi', category: 'rumah_tangga', quantity: null, unit: null, notes: null }
    ])
  })
})

describe('shoppingService: pencocokan bahan resep terhadap stok kulkas', () => {
  it('melewati air dan bahan yang masih segar di kulkas, serta mengalikan porsi bahan kurang', () => {
    const baseIng = { familyId: 'fam-1', createdAt: '2026-12-01T00:00:00Z' }
    const ingredients: RecipeIngredient[] = [
      { ...baseIng, id: 'i-1', recipeId: 'r-1', ingredientName: 'Dada ayam', quantity: 250, unit: 'gr', notes: 'potong dadu', sortOrder: 0 },
      { ...baseIng, id: 'i-2', recipeId: 'r-1', ingredientName: 'Bawang merah', quantity: 4, unit: 'siung', notes: null, sortOrder: 1 },
      { ...baseIng, id: 'i-3', recipeId: 'r-1', ingredientName: 'Wortel', quantity: 2, unit: 'buah', notes: null, sortOrder: 2 },
      { ...baseIng, id: 'i-4', recipeId: 'r-1', ingredientName: 'Air matang', quantity: 500, unit: 'ml', notes: null, sortOrder: 3 }
    ]

    const pantryItems: PantryItem[] = [
      makePantryItem({ id: 'p-1', name: 'Bawang merah', condition: 'fresh', status: 'available' }),
      makePantryItem({ id: 'p-2', name: 'Wortel', condition: 'spoiled', status: 'available' })
    ]

    const drafts = buildRecipeShoppingDrafts({
      recipeId: 'r-1',
      ingredients,
      scaleFactor: 2,
      availablePantryItems: pantryItems
    })

    expect(drafts).toHaveLength(4)

    // Dada ayam belum ada di kulkas -> terpilih otomatis dan dikalikan 2x
    expect(drafts[0]).toMatchObject({
      name: 'Dada ayam',
      category: 'protein',
      quantity: 500,
      unit: 'gram',
      selected: true,
      inPantryLabel: null
    })

    // Bawang merah ada & segar -> tidak dipilih otomatis, menampilkan keterangan stok
    expect(drafts[1]).toMatchObject({
      name: 'Bawang merah',
      selected: false,
      inPantryLabel: 'Ada di kulkas (250 gram)'
    })

    // Wortel di kulkas sudah rusak (spoiled) -> tetap dianggap perlu dibeli
    expect(drafts[2]).toMatchObject({
      name: 'Wortel',
      quantity: 4,
      selected: true,
      inPantryLabel: null
    })

    // Air dapur -> dilewati otomatis
    expect(drafts[3]).toMatchObject({
      name: 'Air matang',
      isWater: true,
      selected: false
    })
  })
})
