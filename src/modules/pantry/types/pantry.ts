export type PantryCategory =
  | 'sayur'
  | 'buah'
  | 'protein'
  | 'dairy'
  | 'bumbu'
  | 'kering'
  | 'minuman'
  | 'lainnya'

export type PantryLocation = 'fridge' | 'freezer' | 'pantry'

export type PantryExpirySource = 'manual' | 'ai_estimated' | 'package_label'

export type PantryCondition = 'fresh' | 'use_soon' | 'expiring' | 'spoiled'

export type PantryStatus = 'available' | 'consumed' | 'discarded'

export type PantryExpiryUrgency = 'expired' | 'expiring_soon' | 'fresh' | 'none'

export const PANTRY_CATEGORIES: readonly { value: PantryCategory; label: string }[] = [
  { value: 'sayur', label: 'Sayur' },
  { value: 'buah', label: 'Buah' },
  { value: 'protein', label: 'Protein & Daging' },
  { value: 'dairy', label: 'Susu & Olahan' },
  { value: 'bumbu', label: 'Bumbu & Rempah' },
  { value: 'kering', label: 'Bahan Kering' },
  { value: 'minuman', label: 'Minuman' },
  { value: 'lainnya', label: 'Lainnya' }
] as const

export const PANTRY_CATEGORY_LABELS: Record<PantryCategory, string> = {
  sayur: 'Sayur',
  buah: 'Buah',
  protein: 'Protein & Daging',
  dairy: 'Susu & Olahan',
  bumbu: 'Bumbu & Rempah',
  kering: 'Bahan Kering',
  minuman: 'Minuman',
  lainnya: 'Lainnya'
}

export const PANTRY_LOCATIONS: readonly { value: PantryLocation; label: string }[] = [
  { value: 'fridge', label: 'Kulkas' },
  { value: 'freezer', label: 'Freezer' },
  { value: 'pantry', label: 'Suhu Ruang / Rak' }
] as const

export const PANTRY_LOCATION_LABELS: Record<PantryLocation, string> = {
  fridge: 'Kulkas',
  freezer: 'Freezer',
  pantry: 'Suhu Ruang'
}

export const PANTRY_CONDITIONS: readonly { value: PantryCondition; label: string }[] = [
  { value: 'fresh', label: 'Segar' },
  { value: 'use_soon', label: 'Segera Pakai' },
  { value: 'expiring', label: 'Hampir Basi' },
  { value: 'spoiled', label: 'Rusak / Buang' }
] as const

export const PANTRY_CONDITION_LABELS: Record<PantryCondition, string> = {
  fresh: 'Segar',
  use_soon: 'Segera Pakai',
  expiring: 'Hampir Basi',
  spoiled: 'Rusak'
}

export interface PantryItem {
  id: string
  familyId: string
  name: string
  category: PantryCategory
  storageLocation: PantryLocation
  quantity: number | null
  unit: string | null
  purchasedAt: string
  expiresAt: string | null
  expirySource: PantryExpirySource
  condition: PantryCondition
  status: PantryStatus
  storageTip: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface SavePantryItemInput {
  name: string
  category: PantryCategory
  storageLocation: PantryLocation
  quantity?: number | null | undefined
  unit?: string | null | undefined
  purchasedAt?: string | undefined
  expiresAt?: string | null | undefined
  expirySource?: PantryExpirySource | undefined
  condition?: PantryCondition | undefined
  storageTip?: string | null | undefined
  notes?: string | null | undefined
}
