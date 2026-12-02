import type { PantryCategory, PantryLocation } from '@/modules/pantry/types/pantry'

export type ShoppingListStatus = 'active' | 'completed' | 'archived'

export type ShoppingCategory =
  | 'sayur'
  | 'buah'
  | 'protein'
  | 'dairy'
  | 'bumbu'
  | 'kering'
  | 'minuman'
  | 'rumah_tangga'
  | 'kesehatan'
  | 'lainnya'

export const SHOPPING_CATEGORIES: readonly { value: ShoppingCategory; label: string }[] = [
  { value: 'sayur', label: 'Sayur' },
  { value: 'buah', label: 'Buah' },
  { value: 'protein', label: 'Protein & Daging' },
  { value: 'dairy', label: 'Susu & Olahan' },
  { value: 'bumbu', label: 'Bumbu & Rempah' },
  { value: 'kering', label: 'Bahan Kering' },
  { value: 'minuman', label: 'Minuman' },
  { value: 'rumah_tangga', label: 'Kebutuhan Rumah' },
  { value: 'kesehatan', label: 'Kesehatan & Perawatan' },
  { value: 'lainnya', label: 'Lainnya' }
] as const

export const SHOPPING_CATEGORY_LABELS: Record<ShoppingCategory, string> = {
  sayur: 'Sayur',
  buah: 'Buah',
  protein: 'Protein & Daging',
  dairy: 'Susu & Olahan',
  bumbu: 'Bumbu & Rempah',
  kering: 'Bahan Kering',
  minuman: 'Minuman',
  rumah_tangga: 'Kebutuhan Rumah',
  kesehatan: 'Kesehatan & Perawatan',
  lainnya: 'Lainnya'
}

export const FOOD_SHOPPING_CATEGORIES: ReadonlySet<ShoppingCategory> = new Set<ShoppingCategory>([
  'sayur',
  'buah',
  'protein',
  'dairy',
  'bumbu',
  'kering',
  'minuman'
])

export const SHOPPING_STATUS_LABELS: Record<ShoppingListStatus, string> = {
  active: 'Aktif',
  completed: 'Selesai',
  archived: 'Diarsipkan'
}

export interface ShoppingList {
  id: string
  familyId: string
  title: string
  storeName: string | null
  plannedFor: string | null
  status: ShoppingListStatus
  completedAt: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface ShoppingItem {
  id: string
  familyId: string
  listId: string
  name: string
  category: ShoppingCategory
  quantity: number | null
  unit: string | null
  estimatedPrice: number | null
  assignedMemberId: string | null
  sourceRecipeId: string | null
  isChecked: boolean
  checkedAt: string | null
  restockedAt: string | null
  notes: string | null
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface ShoppingListSummary {
  list: ShoppingList
  totalItems: number
  checkedItems: number
  uncheckedItems: number
  pricedItemsCount: number
  unpricedItemsCount: number
  estimatedTotalRp: number
  checkedTotalRp: number
  pendingRestockFoodCount: number
}

export interface SaveShoppingListInput {
  title: string
  storeName?: string | null | undefined
  plannedFor?: string | null | undefined
  notes?: string | null | undefined
}

export interface SaveShoppingItemInput {
  name: string
  category: ShoppingCategory
  quantity?: number | null | undefined
  unit?: string | null | undefined
  estimatedPrice?: number | null | undefined
  assignedMemberId?: string | null | undefined
  sourceRecipeId?: string | null | undefined
  notes?: string | null | undefined
}

export interface RestockShoppingItemInput {
  shoppingItemId: string
  storageLocation: PantryLocation
  category?: PantryCategory | undefined
  expiresAt?: string | null | undefined
}

export interface RecipeShoppingDraftItem {
  ingredientId: string
  name: string
  category: ShoppingCategory
  quantity: number | null
  unit: string | null
  notes: string | null
  sourceRecipeId: string
  selected: boolean
  inPantryLabel: string | null
  isWater: boolean
}
