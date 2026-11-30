import { getSupabase } from '@/lib/supabase'
import type {
  PantryCategory,
  PantryCondition,
  PantryExpirySource,
  PantryItem,
  PantryLocation,
  PantryStatus,
  SavePantryItemInput
} from '@/modules/pantry/types/pantry'

interface PantryItemRow {
  id: string
  family_id: string
  name: string
  category: PantryCategory
  storage_location: PantryLocation
  quantity: number | string | null
  unit: string | null
  purchased_at: string
  expires_at: string | null
  expiry_source: PantryExpirySource
  condition: PantryCondition
  status: PantryStatus
  storage_tip: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

function mapRow(row: PantryItemRow): PantryItem {
  return {
    id: row.id,
    familyId: row.family_id,
    name: row.name,
    category: row.category,
    storageLocation: row.storage_location,
    quantity: row.quantity === null ? null : Number(row.quantity),
    unit: row.unit,
    purchasedAt: row.purchased_at,
    expiresAt: row.expires_at,
    expirySource: row.expiry_source,
    condition: row.condition,
    status: row.status,
    storageTip: row.storage_tip,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function toDbPayload(familyId: string, input: SavePantryItemInput) {
  return {
    family_id: familyId,
    name: input.name.trim(),
    category: input.category,
    storage_location: input.storageLocation,
    quantity: input.quantity ?? null,
    unit: input.unit?.trim() || null,
    purchased_at: input.purchasedAt || undefined,
    expires_at: input.expiresAt || null,
    expiry_source: input.expirySource ?? 'manual',
    condition: input.condition ?? 'fresh',
    storage_tip: input.storageTip?.trim() || null,
    notes: input.notes?.trim() || null
  }
}

function mapPantryError(err: { code?: string; message?: string } | null, fallback: string): Error {
  if (!err) return new Error(fallback)
  if (err.code === '42P01') {
    return new Error(
      'Tabel stok kulkas belum tersedia di database. Jalankan migration 006_pantry_module.sql di Supabase SQL Editor.'
    )
  }
  if (err.code === '42501') {
    return new Error('Anda tidak memiliki izin untuk mengakses data stok kulkas keluarga ini.')
  }
  return new Error(fallback)
}

export const pantryRepository = {
  async listByFamily(familyId: string, status: PantryStatus = 'available'): Promise<PantryItem[]> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('pantry_items')
      .select('*')
      .eq('family_id', familyId)
      .eq('status', status)
      .order('expires_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })

    if (error) {
      throw mapPantryError(error, 'Gagal memuat daftar stok kulkas.')
    }

    return ((data ?? []) as PantryItemRow[]).map(mapRow)
  },

  async createMany(familyId: string, inputs: SavePantryItemInput[]): Promise<PantryItem[]> {
    if (inputs.length === 0) return []
    const supabase = getSupabase()
    const rows = inputs.map((item) => toDbPayload(familyId, item))
    const { data, error } = await supabase.from('pantry_items').insert(rows).select('*')

    if (error) {
      throw mapPantryError(error, 'Gagal menambahkan bahan ke stok kulkas.')
    }

    return ((data ?? []) as PantryItemRow[]).map(mapRow)
  },

  async updateItem(
    familyId: string,
    id: string,
    patch: Partial<SavePantryItemInput> & { status?: PantryStatus }
  ): Promise<PantryItem> {
    const supabase = getSupabase()
    const updates: Record<string, unknown> = {}
    if (patch.name !== undefined) updates.name = patch.name.trim()
    if (patch.category !== undefined) updates.category = patch.category
    if (patch.storageLocation !== undefined) updates.storage_location = patch.storageLocation
    if (patch.quantity !== undefined) updates.quantity = patch.quantity
    if (patch.unit !== undefined) updates.unit = patch.unit?.trim() || null
    if (patch.purchasedAt !== undefined) updates.purchased_at = patch.purchasedAt
    if (patch.expiresAt !== undefined) updates.expires_at = patch.expiresAt || null
    if (patch.expirySource !== undefined) updates.expiry_source = patch.expirySource
    if (patch.condition !== undefined) updates.condition = patch.condition
    if (patch.storageTip !== undefined) updates.storage_tip = patch.storageTip?.trim() || null
    if (patch.notes !== undefined) updates.notes = patch.notes?.trim() || null
    if (patch.status !== undefined) updates.status = patch.status

    const { data, error } = await supabase
      .from('pantry_items')
      .update(updates)
      .eq('id', id)
      .eq('family_id', familyId)
      .select('*')
      .single()

    if (error || !data) {
      throw mapPantryError(error, 'Gagal memperbarui bahan kulkas.')
    }

    return mapRow(data as PantryItemRow)
  },

  async deleteItem(familyId: string, id: string): Promise<void> {
    const supabase = getSupabase()
    const { error } = await supabase
      .from('pantry_items')
      .delete()
      .eq('id', id)
      .eq('family_id', familyId)

    if (error) {
      throw mapPantryError(error, 'Gagal menghapus bahan dari stok kulkas.')
    }
  }
}
