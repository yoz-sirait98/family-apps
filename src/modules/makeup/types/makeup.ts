export type MakeupCategory =
  | 'face'
  | 'lip'
  | 'eye'
  | 'cheek'
  | 'skincare'
  | 'sunscreen'
  | 'fragrance'
  | 'tool'
  | 'other'

export type MakeupSourceMode = 'manual' | 'ai_ocr'

export type MakeupStatus = 'active' | 'finished' | 'discarded'

export type MakeupUrgency = 'expired' | 'expiring_soon' | 'safe' | 'unopened' | 'unknown'

export const MAKEUP_CATEGORIES: readonly {
  value: MakeupCategory
  label: string
  shortLabel: string
}[] = [
  { value: 'face', label: 'Wajah (Foundation / Cushion / Primer)', shortLabel: 'Wajah' },
  { value: 'lip', label: 'Bibir (Lipstik / Lip Cream / Balm)', shortLabel: 'Bibir' },
  { value: 'eye', label: 'Mata (Maskara / Eyeliner / Eyeshadow)', shortLabel: 'Mata' },
  { value: 'cheek', label: 'Pipi (Blush / Highlighter / Bronzer)', shortLabel: 'Pipi' },
  { value: 'skincare', label: 'Skincare (Serum / Pelembap / Toner)', shortLabel: 'Skincare' },
  { value: 'sunscreen', label: 'Sunscreen / Tabir Surya', shortLabel: 'Sunscreen' },
  { value: 'fragrance', label: 'Parfum / Body Mist', shortLabel: 'Parfum' },
  { value: 'tool', label: 'Alat (Spons / Kuas)', shortLabel: 'Alat' },
  { value: 'other', label: 'Lainnya', shortLabel: 'Lainnya' }
] as const

export const MAKEUP_CATEGORY_LABELS: Record<MakeupCategory, string> = {
  face: 'Wajah',
  lip: 'Bibir',
  eye: 'Mata',
  cheek: 'Pipi',
  skincare: 'Skincare',
  sunscreen: 'Sunscreen',
  fragrance: 'Parfum',
  tool: 'Alat',
  other: 'Lainnya'
}

export const PAO_PRESETS = [3, 6, 9, 12, 18, 24, 36] as const

export interface MakeupItem {
  id: string
  familyId: string
  memberId: string | null
  brand: string
  productName: string
  shade: string | null
  category: MakeupCategory
  paoMonths: number | null
  openedAt: string | null
  expiresAt: string | null
  batchCode: string | null
  photoPath: string | null
  sourceMode: MakeupSourceMode
  status: MakeupStatus
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface SaveMakeupItemInput {
  memberId?: string | null
  brand: string
  productName: string
  shade?: string | null
  category: MakeupCategory
  paoMonths?: number | null
  openedAt?: string | null
  expiresAt?: string | null
  batchCode?: string | null
  photoPath?: string | null
  sourceMode?: MakeupSourceMode
  notes?: string | null
}

export interface SaveMakeupWithPhotoInput extends SaveMakeupItemInput {
  existingPhotoPath?: string | null
  newPhotoFile?: File | null
  removePhoto?: boolean
}

export interface SaveMakeupResult {
  item: MakeupItem
  photoUploadError: string | null
}

export interface MakeupOcrDraft {
  brand: string | null
  productName: string | null
  shade: string | null
  category: MakeupCategory
  paoMonths: number | null
  expiresAt: string | null
  batchCode: string | null
  ocrNotes: string | null
}
