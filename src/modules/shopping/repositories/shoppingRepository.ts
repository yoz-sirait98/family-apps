import { getSupabase } from '@/lib/supabase'
import { mapShoppingError } from './shoppingErrorMapper'
import type {
  RestockShoppingItemInput,
  SaveShoppingItemInput,
  SaveShoppingListInput,
  ShoppingCategory,
  ShoppingItem,
  ShoppingList,
  ShoppingListStatus
} from '@/modules/shopping/types/shopping'

interface ShoppingListRow {
  id: string
  family_id: string
  title: string
  store_name: string | null
  planned_for: string | null
  status: ShoppingListStatus
  completed_at: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

interface ShoppingItemRow {
  id: string
  family_id: string
  list_id: string
  name: string
  category: ShoppingCategory
  quantity: number | string | null
  unit: string | null
  estimated_price: number | string | null
  assigned_member_id: string | null
  source_recipe_id: string | null
  is_checked: boolean
  checked_at: string | null
  restocked_at: string | null
  notes: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

function mapListRow(row: ShoppingListRow): ShoppingList {
  return {
    id: row.id,
    familyId: row.family_id,
    title: row.title,
    storeName: row.store_name,
    plannedFor: row.planned_for,
    status: row.status,
    completedAt: row.completed_at,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapItemRow(row: ShoppingItemRow): ShoppingItem {
  return {
    id: row.id,
    familyId: row.family_id,
    listId: row.list_id,
    name: row.name,
    category: row.category,
    quantity: row.quantity === null ? null : Number(row.quantity),
    unit: row.unit,
    estimatedPrice: row.estimated_price === null ? null : Number(row.estimated_price),
    assignedMemberId: row.assigned_member_id,
    sourceRecipeId: row.source_recipe_id,
    isChecked: row.is_checked,
    checkedAt: row.checked_at,
    restockedAt: row.restocked_at,
    notes: row.notes,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export { mapShoppingError }

export const shoppingRepository = {
  async listListsByFamily(familyId: string): Promise<ShoppingList[]> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('shopping_lists')
      .select('*')
      .eq('family_id', familyId)
      .neq('status', 'archived')
      .order('created_at', { ascending: false })

    if (error) {
      throw mapShoppingError(error, 'Gagal memuat daftar belanja.')
    }

    return ((data ?? []) as ShoppingListRow[]).map(mapListRow)
  },

  async getListById(familyId: string, listId: string): Promise<ShoppingList | null> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('shopping_lists')
      .select('*')
      .eq('family_id', familyId)
      .eq('id', listId)
      .maybeSingle()

    if (error) {
      throw mapShoppingError(error, 'Gagal memuat detail daftar belanja.')
    }

    return data ? mapListRow(data as ShoppingListRow) : null
  },

  async listItemsByFamily(familyId: string): Promise<ShoppingItem[]> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('shopping_items')
      .select('*')
      .eq('family_id', familyId)
      .order('is_checked', { ascending: true })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })

    if (error) {
      throw mapShoppingError(error, 'Gagal memuat rincian barang belanja.')
    }

    return ((data ?? []) as ShoppingItemRow[]).map(mapItemRow)
  },

  async listItemsByList(familyId: string, listId: string): Promise<ShoppingItem[]> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('shopping_items')
      .select('*')
      .eq('family_id', familyId)
      .eq('list_id', listId)
      .order('is_checked', { ascending: true })
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true })

    if (error) {
      throw mapShoppingError(error, 'Gagal memuat daftar barang belanja.')
    }

    return ((data ?? []) as ShoppingItemRow[]).map(mapItemRow)
  },

  async createList(familyId: string, input: SaveShoppingListInput): Promise<ShoppingList> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('shopping_lists')
      .insert({
        family_id: familyId,
        title: input.title.trim(),
        store_name: input.storeName?.trim() || null,
        planned_for: input.plannedFor || null,
        notes: input.notes?.trim() || null
      })
      .select('*')
      .single()

    if (error || !data) {
      throw mapShoppingError(error, 'Gagal membuat daftar belanja baru.')
    }

    return mapListRow(data as ShoppingListRow)
  },

  async createListWithItems(
    familyId: string,
    input: SaveShoppingListInput,
    items: SaveShoppingItemInput[]
  ): Promise<string> {
    const supabase = getSupabase()
    const rpcItems = items.map((item) => ({
      name: item.name.trim(),
      category: item.category,
      quantity: item.quantity ?? null,
      unit: item.unit?.trim() || null,
      estimatedPrice: item.estimatedPrice ?? null,
      assignedMemberId: item.assignedMemberId || null,
      sourceRecipeId: item.sourceRecipeId || null,
      notes: item.notes?.trim() || null
    }))

    const { data, error } = await supabase.rpc('create_shopping_list_with_items', {
      p_family_id: familyId,
      p_title: input.title.trim(),
      p_store_name: input.storeName?.trim() || null,
      p_planned_for: input.plannedFor || null,
      p_notes: input.notes?.trim() || null,
      p_items: rpcItems
    })

    if (error || typeof data !== 'string') {
      throw mapShoppingError(error, 'Gagal membuat daftar belanja beserta barangnya.')
    }

    return data
  },

  async updateList(
    familyId: string,
    listId: string,
    patch: Partial<SaveShoppingListInput> & {
      status?: ShoppingListStatus
      completedAt?: string | null
    }
  ): Promise<ShoppingList> {
    const supabase = getSupabase()
    const updates: Record<string, unknown> = {}
    if (patch.title !== undefined) updates.title = patch.title.trim()
    if (patch.storeName !== undefined) updates.store_name = patch.storeName?.trim() || null
    if (patch.plannedFor !== undefined) updates.planned_for = patch.plannedFor || null
    if (patch.notes !== undefined) updates.notes = patch.notes?.trim() || null
    if (patch.status !== undefined) updates.status = patch.status
    if (patch.completedAt !== undefined) updates.completed_at = patch.completedAt

    const { data, error } = await supabase
      .from('shopping_lists')
      .update(updates)
      .eq('family_id', familyId)
      .eq('id', listId)
      .select('*')
      .single()

    if (error || !data) {
      throw mapShoppingError(error, 'Gagal memperbarui daftar belanja.')
    }

    return mapListRow(data as ShoppingListRow)
  },

  async deleteList(familyId: string, listId: string): Promise<void> {
    const supabase = getSupabase()
    const { error } = await supabase
      .from('shopping_lists')
      .delete()
      .eq('family_id', familyId)
      .eq('id', listId)

    if (error) {
      throw mapShoppingError(error, 'Gagal menghapus daftar belanja.')
    }
  },

  async addItems(
    familyId: string,
    listId: string,
    inputs: SaveShoppingItemInput[],
    startingSortOrder = 0
  ): Promise<ShoppingItem[]> {
    if (inputs.length === 0) return []
    const supabase = getSupabase()
    const rows = inputs.map((item, idx) => ({
      family_id: familyId,
      list_id: listId,
      name: item.name.trim(),
      category: item.category,
      quantity: item.quantity ?? null,
      unit: item.unit?.trim() || null,
      estimated_price: item.estimatedPrice ?? null,
      assigned_member_id: item.assignedMemberId || null,
      source_recipe_id: item.sourceRecipeId || null,
      notes: item.notes?.trim() || null,
      sort_order: startingSortOrder + idx
    }))

    const { data, error } = await supabase.from('shopping_items').insert(rows).select('*')

    if (error) {
      throw mapShoppingError(error, 'Gagal menambahkan barang ke daftar belanja.')
    }

    return ((data ?? []) as ShoppingItemRow[]).map(mapItemRow)
  },

  async updateItem(
    familyId: string,
    itemId: string,
    patch: Partial<SaveShoppingItemInput> & {
      isChecked?: boolean
      checkedAt?: string | null
    }
  ): Promise<ShoppingItem> {
    const supabase = getSupabase()
    const updates: Record<string, unknown> = {}
    if (patch.name !== undefined) updates.name = patch.name.trim()
    if (patch.category !== undefined) updates.category = patch.category
    if (patch.quantity !== undefined) updates.quantity = patch.quantity
    if (patch.unit !== undefined) updates.unit = patch.unit?.trim() || null
    if (patch.estimatedPrice !== undefined) updates.estimated_price = patch.estimatedPrice
    if (patch.assignedMemberId !== undefined) {
      updates.assigned_member_id = patch.assignedMemberId || null
    }
    if (patch.sourceRecipeId !== undefined) {
      updates.source_recipe_id = patch.sourceRecipeId || null
    }
    if (patch.notes !== undefined) updates.notes = patch.notes?.trim() || null
    if (patch.isChecked !== undefined) updates.is_checked = patch.isChecked
    if (patch.checkedAt !== undefined) updates.checked_at = patch.checkedAt

    const { data, error } = await supabase
      .from('shopping_items')
      .update(updates)
      .eq('family_id', familyId)
      .eq('id', itemId)
      .select('*')
      .single()

    if (error || !data) {
      throw mapShoppingError(error, 'Gagal memperbarui barang belanja.')
    }

    return mapItemRow(data as ShoppingItemRow)
  },

  async deleteItem(familyId: string, itemId: string): Promise<void> {
    const supabase = getSupabase()
    const { error } = await supabase
      .from('shopping_items')
      .delete()
      .eq('family_id', familyId)
      .eq('id', itemId)

    if (error) {
      throw mapShoppingError(error, 'Gagal menghapus barang belanja.')
    }
  },

  async deleteCheckedItems(familyId: string, listId: string): Promise<void> {
    const supabase = getSupabase()
    const { error } = await supabase
      .from('shopping_items')
      .delete()
      .eq('family_id', familyId)
      .eq('list_id', listId)
      .eq('is_checked', true)

    if (error) {
      throw mapShoppingError(error, 'Gagal membersihkan barang yang sudah dicentang.')
    }
  },

  async restockToPantry(listId: string, entries: RestockShoppingItemInput[]): Promise<number> {
    if (entries.length === 0) return 0
    const supabase = getSupabase()
    const payload = entries.map((entry) => ({
      shoppingItemId: entry.shoppingItemId,
      storageLocation: entry.storageLocation,
      category: entry.category ?? null,
      expiresAt: entry.expiresAt || null
    }))

    const { data, error } = await supabase.rpc('restock_shopping_items_to_pantry', {
      p_list_id: listId,
      p_entries: payload
    })

    if (error) {
      throw mapShoppingError(error, 'Gagal memindahkan bahan belanja ke stok kulkas.')
    }

    return typeof data === 'number' ? data : Number(data ?? 0)
  }
}
