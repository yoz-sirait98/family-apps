import type { PantryCategory, PantryItem, PantryLocation } from '@/modules/pantry/types/pantry'
import type { RecipeIngredient } from '@/modules/recipes/types/recipe'
import {
  formatKitchenNumber,
  normalizeKnownUnit,
  parseBulkIngredientsText,
  scaleIngredientQuantity
} from '@/modules/recipes/services/recipeKitchenService'
import {
  FOOD_SHOPPING_CATEGORIES,
  SHOPPING_CATEGORIES,
  SHOPPING_CATEGORY_LABELS,
  type RecipeShoppingDraftItem,
  type SaveShoppingItemInput,
  type ShoppingCategory,
  type ShoppingItem,
  type ShoppingList,
  type ShoppingListSummary
} from '@/modules/shopping/types/shopping'

export const MAX_SHOPPING_ITEM_PRICE_RP = 1_000_000_000

const idrFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0
})

const CATEGORY_KEYWORDS: readonly { category: ShoppingCategory; keywords: readonly string[] }[] = [
  {
    category: 'kesehatan',
    keywords: [
      'obat',
      'vitamin',
      'paracetamol',
      'parasetamol',
      'ibuprofen',
      'plester',
      'perban',
      'antiseptik',
      'minyak kayu putih',
      'minyak telon',
      'balsem',
      'salep',
      'masker medis',
      'termometer',
      'kapas',
      'alkohol'
    ]
  },
  {
    category: 'rumah_tangga',
    keywords: [
      'sabun',
      'sampo',
      'shampoo',
      'detergen',
      'deterjen',
      'pewangi',
      'pelembut',
      'pembersih',
      'karbol',
      'tisu',
      'tissue',
      'popok',
      'pampers',
      'pembalut',
      'pasta gigi',
      'odol',
      'sikat gigi',
      'spons',
      'plastik sampah',
      'kantong sampah',
      'baterai',
      'lampu',
      'pel',
      'sapu'
    ]
  },
  {
    category: 'protein',
    keywords: [
      'ayam',
      'sapi',
      'daging',
      'ikan',
      'udang',
      'cumi',
      'telur',
      'tahu',
      'tempe',
      'sosis',
      'bakso',
      'nugget',
      'kornet',
      'sarden',
      'tuna',
      'salmon',
      'lele',
      'nila',
      'gurame',
      'hati ampela'
    ]
  },
  {
    category: 'dairy',
    keywords: ['susu', 'keju', 'yogurt', 'yoghurt', 'mentega', 'butter', 'krim', 'whipping']
  },
  {
    category: 'sayur',
    keywords: [
      'bayam',
      'kangkung',
      'sawi',
      'pakcoy',
      'wortel',
      'kentang',
      'tomat',
      'timun',
      'mentimun',
      'kol',
      'kubis',
      'brokoli',
      'kembang kol',
      'buncis',
      'kacang panjang',
      'terong',
      'labu',
      'jagung manis',
      'tauge',
      'toge',
      'selada',
      'jamur',
      'seledri',
      'daun bawang',
      'oyong',
      'pare'
    ]
  },
  {
    category: 'buah',
    keywords: [
      'pisang',
      'apel',
      'jeruk',
      'pepaya',
      'semangka',
      'melon',
      'mangga',
      'alpukat',
      'anggur',
      'pir',
      'salak',
      'naga',
      'nanas',
      'stroberi',
      'jambu',
      'rambutan',
      'kelengkeng',
      'lemon',
      'jeruk nipis'
    ]
  },
  {
    category: 'bumbu',
    keywords: [
      'bawang',
      'cabai',
      'cabe',
      'jahe',
      'kunyit',
      'lengkuas',
      'laos',
      'kencur',
      'serai',
      'sereh',
      'daun salam',
      'daun jeruk',
      'kemiri',
      'ketumbar',
      'merica',
      'lada',
      'pala',
      'kayu manis',
      'cengkeh',
      'garam',
      'gula',
      'kecap',
      'saus',
      'saos',
      'terasi',
      'kaldu',
      'penyedap',
      'cuka',
      'wijen',
      'santan'
    ]
  },
  {
    category: 'kering',
    keywords: [
      'beras',
      'tepung',
      'terigu',
      'maizena',
      'tapioka',
      'minyak goreng',
      'minyak',
      'margarin',
      'mie',
      'mi instan',
      'bihun',
      'soun',
      'pasta',
      'makaroni',
      'roti',
      'oat',
      'sereal',
      'kerupuk',
      'kacang tanah',
      'kacang hijau',
      'agar-agar',
      'cokelat bubuk',
      'ragi',
      'baking'
    ]
  },
  {
    category: 'minuman',
    keywords: ['kopi', 'teh', 'sirup', 'jus', 'air mineral', 'galon', 'soda', 'madu']
  }
]

const WATER_NAMES = new Set([
  'air',
  'air putih',
  'air matang',
  'air bersih',
  'air hangat',
  'air panas',
  'air dingin',
  'air es',
  'air secukupnya'
])

export function formatRupiah(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rp 0'
  return `Rp ${idrFormatter.format(Math.round(amount))}`
}

// Menerima angka bulat positif Rupiah (mengabaikan titik pemisah ribuan atau awalan "Rp").
export function parseOptionalRupiahInput(
  raw: string | number | null | undefined
): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      throw new Error('Perkiraan harga tidak valid.')
    }
    if (!Number.isInteger(raw) || raw <= 0) {
      throw new Error('Perkiraan harga harus berupa angka bulat lebih dari Rp 0.')
    }
    if (raw > MAX_SHOPPING_ITEM_PRICE_RP) {
      throw new Error('Perkiraan harga melebihi batas wajar (maksimal Rp 1.000.000.000).')
    }
    return raw
  }

  const trimmed = raw.trim()
  if (!trimmed) return null

  const withoutPrefix = trimmed.replace(/^rp\.?\s*/i, '').trim()
  if (!withoutPrefix) return null

  if (withoutPrefix.startsWith('-')) {
    throw new Error('Perkiraan harga harus lebih dari Rp 0.')
  }

  if (/,/.test(withoutPrefix)) {
    throw new Error('Masukkan harga dalam Rupiah bulat tanpa desimal koma.')
  }

  const digitsOnly = withoutPrefix.replace(/\./g, '').replace(/\s+/g, '')
  if (!/^\d+$/.test(digitsOnly)) {
    throw new Error('Perkiraan harga harus berupa angka bulat Rupiah (contoh: 25000).')
  }

  const parsed = Number(digitsOnly)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error('Perkiraan harga harus lebih dari Rp 0.')
  }
  if (parsed > MAX_SHOPPING_ITEM_PRICE_RP) {
    throw new Error('Perkiraan harga melebihi batas wajar (maksimal Rp 1.000.000.000).')
  }

  return parsed
}

export function parseOptionalQuantityInput(
  raw: string | number | null | undefined
): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) {
      throw new Error('Jumlah barang harus lebih dari 0.')
    }
    return Math.round((raw + Number.EPSILON) * 1000) / 1000
  }

  const trimmed = raw.trim()
  if (!trimmed) return null

  const normalized = trimmed.replace(',', '.')
  if (!/^\d+(?:\.\d{1,3})?$/.test(normalized)) {
    throw new Error('Jumlah barang harus berupa angka positif (maksimal 3 angka desimal).')
  }

  const value = Number(normalized)
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Jumlah barang harus lebih dari 0.')
  }

  return Math.round((value + Number.EPSILON) * 1000) / 1000
}

export function formatItemQuantityLabel(
  item: Pick<ShoppingItem, 'quantity' | 'unit'>
): string {
  const parts: string[] = []
  if (item.quantity !== null && Number.isFinite(item.quantity)) {
    parts.push(formatKitchenNumber(item.quantity))
  }
  if (item.unit && item.unit.trim()) {
    parts.push(item.unit.trim())
  }
  return parts.join(' ')
}

export function inferShoppingCategoryFromName(name: string): ShoppingCategory {
  const lowered = name.trim().toLowerCase()
  if (!lowered) return 'lainnya'

  for (const group of CATEGORY_KEYWORDS) {
    for (const kw of group.keywords) {
      if (lowered === kw || lowered.includes(kw)) {
        return group.category
      }
    }
  }

  return 'lainnya'
}

export function isFoodShoppingCategory(category: ShoppingCategory): boolean {
  return FOOD_SHOPPING_CATEGORIES.has(category)
}

export function toPantryCategory(category: ShoppingCategory): PantryCategory {
  if (
    category === 'sayur' ||
    category === 'buah' ||
    category === 'protein' ||
    category === 'dairy' ||
    category === 'bumbu' ||
    category === 'kering' ||
    category === 'minuman'
  ) {
    return category
  }
  return 'lainnya'
}

export function defaultPantryLocationForCategory(category: ShoppingCategory): PantryLocation {
  if (
    category === 'sayur' ||
    category === 'buah' ||
    category === 'protein' ||
    category === 'dairy'
  ) {
    return 'fridge'
  }
  return 'pantry'
}

export function canItemRestockToPantry(item: ShoppingItem): boolean {
  return item.isChecked && item.restockedAt === null && isFoodShoppingCategory(item.category)
}

export function summarizeShoppingList(
  list: ShoppingList,
  items: readonly ShoppingItem[]
): ShoppingListSummary {
  let checkedItems = 0
  let pricedItemsCount = 0
  let estimatedTotalRp = 0
  let checkedTotalRp = 0
  let pendingRestockFoodCount = 0

  for (const item of items) {
    if (item.isChecked) {
      checkedItems += 1
    }
    if (item.estimatedPrice !== null && item.estimatedPrice > 0) {
      pricedItemsCount += 1
      estimatedTotalRp += item.estimatedPrice
      if (item.isChecked) {
        checkedTotalRp += item.estimatedPrice
      }
    }
    if (canItemRestockToPantry(item)) {
      pendingRestockFoodCount += 1
    }
  }

  const totalItems = items.length
  return {
    list,
    totalItems,
    checkedItems,
    uncheckedItems: totalItems - checkedItems,
    pricedItemsCount,
    unpricedItemsCount: totalItems - pricedItemsCount,
    estimatedTotalRp,
    checkedTotalRp,
    pendingRestockFoodCount
  }
}

export function sortShoppingLists(lists: readonly ShoppingList[]): ShoppingList[] {
  return [...lists].sort((a, b) => {
    const rank = (status: ShoppingList['status']) => {
      if (status === 'active') return 0
      if (status === 'completed') return 1
      return 2
    }

    const rankDiff = rank(a.status) - rank(b.status)
    if (rankDiff !== 0) return rankDiff

    if (a.status === 'active' && b.status === 'active') {
      if (a.plannedFor && b.plannedFor && a.plannedFor !== b.plannedFor) {
        return a.plannedFor.localeCompare(b.plannedFor)
      }
      if (a.plannedFor && !b.plannedFor) return -1
      if (!a.plannedFor && b.plannedFor) return 1
      return b.createdAt.localeCompare(a.createdAt)
    }

    const aDone = a.completedAt ?? a.updatedAt
    const bDone = b.completedAt ?? b.updatedAt
    return bDone.localeCompare(aDone)
  })
}

export function sortShoppingItems(items: readonly ShoppingItem[]): ShoppingItem[] {
  return [...items].sort((a, b) => {
    if (a.isChecked !== b.isChecked) {
      return a.isChecked ? 1 : -1
    }
    if (a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder
    }
    return a.createdAt.localeCompare(b.createdAt)
  })
}

export function groupShoppingItemsByCategory(
  items: readonly ShoppingItem[]
): Array<{ category: ShoppingCategory; label: string; items: ShoppingItem[] }> {
  const buckets = new Map<ShoppingCategory, ShoppingItem[]>()
  for (const item of items) {
    const list = buckets.get(item.category)
    if (list) {
      list.push(item)
    } else {
      buckets.set(item.category, [item])
    }
  }

  const groups: Array<{ category: ShoppingCategory; label: string; items: ShoppingItem[] }> = []
  for (const cat of SHOPPING_CATEGORIES) {
    const bucket = buckets.get(cat.value)
    if (bucket && bucket.length > 0) {
      groups.push({
        category: cat.value,
        label: SHOPPING_CATEGORY_LABELS[cat.value],
        items: sortShoppingItems(bucket)
      })
    }
  }

  return groups
}

export function parseBulkShoppingItems(raw: string): SaveShoppingItemInput[] {
  const parsed = parseBulkIngredientsText(raw)
  return parsed.map((row) => {
    const qty = row.quantityText ? Number(row.quantityText) : null
    const validQty = qty !== null && Number.isFinite(qty) && qty > 0 ? qty : null
    const unit = row.unit ? normalizeKnownUnit(row.unit) : null
    return {
      name: row.ingredientName.trim(),
      category: inferShoppingCategoryFromName(row.ingredientName),
      quantity: validQty,
      unit: unit || null,
      notes: row.notes.trim() || null
    }
  })
}

function normalizeMatchTokens(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function findMatchingPantryItem(
  ingredientName: string,
  pantryItems: readonly PantryItem[]
): PantryItem | null {
  const target = normalizeMatchTokens(ingredientName)
  if (!target || target.length < 2) return null

  for (const item of pantryItems) {
    if (item.status !== 'available' || item.condition === 'spoiled') continue
    const candidate = normalizeMatchTokens(item.name)
    if (!candidate) continue

    if (candidate === target) return item

    if (candidate.length >= 4 && target.includes(candidate)) {
      return item
    }
    if (target.length >= 4 && candidate.includes(target)) {
      return item
    }
  }

  return null
}

function formatPantryStockSummary(item: PantryItem): string {
  const parts = ['Ada di kulkas']
  const qtyParts: string[] = []
  if (item.quantity !== null && Number.isFinite(item.quantity)) {
    qtyParts.push(formatKitchenNumber(item.quantity))
  }
  if (item.unit && item.unit.trim()) {
    qtyParts.push(item.unit.trim())
  }
  if (qtyParts.length > 0) {
    parts.push(`(${qtyParts.join(' ')})`)
  }
  return parts.join(' ')
}

export function buildRecipeShoppingDrafts(params: {
  recipeId: string
  ingredients: readonly RecipeIngredient[]
  scaleFactor: number
  availablePantryItems: readonly PantryItem[]
}): RecipeShoppingDraftItem[] {
  return params.ingredients.map((ing) => {
    const cleanName = ing.ingredientName.trim()
    const normalizedName = normalizeMatchTokens(cleanName)
    const isWater = WATER_NAMES.has(normalizedName)
    const matchedPantry = isWater
      ? null
      : findMatchingPantryItem(cleanName, params.availablePantryItems)
    const scaledQty = scaleIngredientQuantity(ing.quantity, params.scaleFactor)
    const normalizedUnit = ing.unit ? normalizeKnownUnit(ing.unit) : ''

    return {
      ingredientId: ing.id,
      name: cleanName,
      category: inferShoppingCategoryFromName(cleanName),
      quantity: scaledQty !== null && scaledQty > 0 ? scaledQty : null,
      unit: normalizedUnit || null,
      notes: ing.notes?.trim() || null,
      sourceRecipeId: params.recipeId,
      selected: !isWater && matchedPantry === null,
      inPantryLabel: matchedPantry ? formatPantryStockSummary(matchedPantry) : null,
      isWater
    }
  })
}
