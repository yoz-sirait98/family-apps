import { getSupabase } from '@/lib/supabase'
import type {
  MakeupCategory,
  MakeupItem,
  MakeupSourceMode,
  MakeupStatus,
  SaveMakeupItemInput
} from '@/modules/makeup/types/makeup'

interface MakeupItemRow {
  id: string
  family_id: string
  member_id: string | null
  brand: string
  product_name: string
  shade: string | null
  category: MakeupCategory
  pao_months: number | null
  opened_at: string | null
  expires_at: string | null
  batch_code: string | null
  photo_path: string | null
  source_mode: MakeupSourceMode
  status: MakeupStatus
  notes: string | null
  created_at: string
  updated_at: string
}

function mapRow(row: MakeupItemRow): MakeupItem {
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    brand: row.brand,
    productName: row.product_name,
    shade: row.shade,
    category: row.category,
    paoMonths: row.pao_months === null ? null : Number(row.pao_months),
    openedAt: row.opened_at,
    expiresAt: row.expires_at,
    batchCode: row.batch_code,
    photoPath: row.photo_path,
    sourceMode: row.source_mode,
    status: row.status,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function toDbPayload(familyId: string, input: SaveMakeupItemInput) {
  return {
    family_id: familyId,
    member_id: input.memberId ?? null,
    brand: input.brand.trim(),
    product_name: input.productName.trim(),
    shade: input.shade?.trim() || null,
    category: input.category,
    pao_months: input.paoMonths ?? null,
    opened_at: input.openedAt || null,
    expires_at: input.expiresAt || null,
    batch_code: input.batchCode?.trim() || null,
    photo_path: input.photoPath?.trim() || null,
    source_mode: input.sourceMode ?? 'manual',
    notes: input.notes?.trim() || null
  }
}

function mapMakeupError(err: { code?: string; message?: string } | null, fallback: string): Error {
  if (!err) return new Error(fallback)
  if (err.code === '42P01') {
    return new Error(
      'Tabel catatan makeup belum tersedia di database. Jalankan migration 012_makeup_module.sql di Supabase SQL Editor.'
    )
  }
  if (err.code === '42501') {
    return new Error('Anda tidak memiliki izin untuk mengakses catatan makeup keluarga ini.')
  }
  return new Error(fallback)
}

export const makeupRepository = {
  async listByFamily(familyId: string): Promise<MakeupItem[]> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('makeup_items')
      .select('*')
      .eq('family_id', familyId)
      .order('created_at', { ascending: false })

    if (error) {
      throw mapMakeupError(error, 'Gagal memuat daftar koleksi makeup.')
    }

    return ((data ?? []) as MakeupItemRow[]).map(mapRow)
  },

  async createItem(familyId: string, input: SaveMakeupItemInput): Promise<MakeupItem> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('makeup_items')
      .insert(toDbPayload(familyId, input))
      .select('*')
      .single()

    if (error || !data) {
      throw mapMakeupError(error, 'Gagal menyimpan produk makeup.')
    }

    return mapRow(data as MakeupItemRow)
  },

  async updateItem(
    familyId: string,
    id: string,
    patch: Partial<SaveMakeupItemInput> & { status?: MakeupStatus }
  ): Promise<MakeupItem> {
    const supabase = getSupabase()
    const updates: Record<string, unknown> = {}
    if (patch.memberId !== undefined) updates.member_id = patch.memberId
    if (patch.brand !== undefined) updates.brand = patch.brand.trim()
    if (patch.productName !== undefined) updates.product_name = patch.productName.trim()
    if (patch.shade !== undefined) updates.shade = patch.shade?.trim() || null
    if (patch.category !== undefined) updates.category = patch.category
    if (patch.paoMonths !== undefined) updates.pao_months = patch.paoMonths
    if (patch.openedAt !== undefined) updates.opened_at = patch.openedAt || null
    if (patch.expiresAt !== undefined) updates.expires_at = patch.expiresAt || null
    if (patch.batchCode !== undefined) updates.batch_code = patch.batchCode?.trim() || null
    if (patch.photoPath !== undefined) updates.photo_path = patch.photoPath?.trim() || null
    if (patch.sourceMode !== undefined) updates.source_mode = patch.sourceMode
    if (patch.status !== undefined) updates.status = patch.status
    if (patch.notes !== undefined) updates.notes = patch.notes?.trim() || null

    const { data, error } = await supabase
      .from('makeup_items')
      .update(updates)
      .eq('id', id)
      .eq('family_id', familyId)
      .select('*')
      .single()

    if (error || !data) {
      throw mapMakeupError(error, 'Gagal memperbarui data produk makeup.')
    }

    return mapRow(data as MakeupItemRow)
  },

  async deleteItem(familyId: string, id: string): Promise<void> {
    const supabase = getSupabase()
    const { error } = await supabase
      .from('makeup_items')
      .delete()
      .eq('id', id)
      .eq('family_id', familyId)

    if (error) {
      throw mapMakeupError(error, 'Gagal menghapus produk makeup.')
    }
  }
}
