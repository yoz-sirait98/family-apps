import { getSupabase } from '@/lib/supabase'
import { mapKrlError } from './krlErrorMapper'
import type { KrlFavoriteRoute, SaveKrlFavoriteInput } from '@/modules/krl/types/krl'

interface KrlFavoriteRouteRow {
  id: string
  family_id: string
  label: string | null
  origin_station_id: string
  destination_station_id: string
  created_at: string
  updated_at: string
}

function mapFavoriteRow(row: KrlFavoriteRouteRow): KrlFavoriteRoute {
  return {
    id: row.id,
    familyId: row.family_id,
    label: row.label,
    originStationId: row.origin_station_id,
    destinationStationId: row.destination_station_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export { mapKrlError }

export const krlFavoriteRepository = {
  async listByFamily(familyId: string): Promise<KrlFavoriteRoute[]> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('krl_favorite_routes')
      .select('*')
      .eq('family_id', familyId)
      .order('created_at', { ascending: true })

    if (error) {
      throw mapKrlError(error, 'Gagal memuat rute tersimpan.')
    }

    return ((data ?? []) as KrlFavoriteRouteRow[]).map(mapFavoriteRow)
  },

  /** Idempoten per pasangan stasiun: pasangan yang sama memperbarui label, bukan menggandakan baris. */
  async saveFavorite(familyId: string, input: SaveKrlFavoriteInput): Promise<KrlFavoriteRoute> {
    const supabase = getSupabase()
    const { data, error } = await supabase
      .from('krl_favorite_routes')
      .upsert(
        {
          family_id: familyId,
          origin_station_id: input.originStationId,
          destination_station_id: input.destinationStationId,
          label: input.label?.trim() || null
        },
        { onConflict: 'family_id,origin_station_id,destination_station_id' }
      )
      .select('*')
      .single()

    if (error || !data) {
      throw mapKrlError(error, 'Gagal menyimpan rute tersimpan.')
    }

    return mapFavoriteRow(data as KrlFavoriteRouteRow)
  },

  async deleteFavorite(familyId: string, favoriteId: string): Promise<void> {
    const supabase = getSupabase()
    const { error } = await supabase
      .from('krl_favorite_routes')
      .delete()
      .eq('family_id', familyId)
      .eq('id', favoriteId)

    if (error) {
      throw mapKrlError(error, 'Gagal menghapus rute tersimpan.')
    }
  }
}
