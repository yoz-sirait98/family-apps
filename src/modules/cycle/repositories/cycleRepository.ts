import { getSupabase } from '@/lib/supabase'
import type {
  CycleDayLog,
  CycleFlow,
  CycleMood,
  CyclePeriod,
  CycleProfile,
  CycleProfileSettings,
  CycleSymptom,
  SaveCycleDayLogInput,
  SaveCyclePeriodInput
} from '@/modules/cycle/types/cycle'

interface CycleProfileRow {
  id: string
  family_id: string
  member_id: string
  cycle_length_days: number
  period_length_days: number
  notes: string | null
  created_at: string
  updated_at: string
}

interface CyclePeriodRow {
  id: string
  family_id: string
  member_id: string
  started_on: string
  ended_on: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

interface CycleDayLogRow {
  id: string
  family_id: string
  member_id: string
  log_date: string
  flow: CycleFlow | null
  pain_level: number | null
  mood: CycleMood | null
  notes: string | null
  created_at: string
  updated_at: string
  cycle_day_symptoms?: Array<{ symptom: CycleSymptom }> | null
}

function mapProfileRow(row: CycleProfileRow): CycleProfile {
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    cycleLengthDays: row.cycle_length_days,
    periodLengthDays: row.period_length_days,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapPeriodRow(row: CyclePeriodRow): CyclePeriod {
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    startedOn: row.started_on,
    endedOn: row.ended_on,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapDayLogRow(row: CycleDayLogRow): CycleDayLog {
  const symptoms = (row.cycle_day_symptoms ?? []).map((entry) => entry.symptom)
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    logDate: row.log_date,
    flow: row.flow,
    painLevel: row.pain_level,
    mood: row.mood,
    notes: row.notes,
    symptoms,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapCycleError(err: { code?: string; message?: string } | null, fallback: string): Error {
  if (!err) return new Error(fallback)
  if (err.code === '42P01') {
    return new Error(
      'Tabel modul siklus belum tersedia di database. Jalankan migration 008_cycle_module.sql di Supabase SQL Editor.'
    )
  }
  if (err.code === '42883' || err.code === 'PGRST202') {
    return new Error(
      'Fungsi penyimpanan catatan siklus belum tersedia. Jalankan migration 008_cycle_module.sql di Supabase SQL Editor.'
    )
  }
  if (err.code === '42501') {
    return new Error('Anda tidak memiliki izin untuk mengakses data siklus keluarga ini.')
  }
  if (err.code === '23505') {
    return new Error('Catatan untuk tanggal ini sudah ada. Ubah catatan yang sudah tersimpan.')
  }
  return new Error(fallback)
}

export const cycleRepository = {
  async getProfile(familyId: string, memberId: string): Promise<CycleProfile | null> {
    const { data, error } = await getSupabase()
      .from('cycle_profiles')
      .select('*')
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .maybeSingle()

    if (error) {
      throw mapCycleError(error, 'Gagal memuat pengaturan siklus.')
    }

    return data ? mapProfileRow(data as CycleProfileRow) : null
  },

  async saveProfile(
    familyId: string,
    memberId: string,
    input: CycleProfileSettings & { notes: string | null }
  ): Promise<CycleProfile> {
    const { data, error } = await getSupabase()
      .from('cycle_profiles')
      .upsert(
        {
          family_id: familyId,
          member_id: memberId,
          cycle_length_days: input.cycleLengthDays,
          period_length_days: input.periodLengthDays,
          notes: input.notes?.trim() || null
        },
        { onConflict: 'family_id,member_id' }
      )
      .select('*')
      .single()

    if (error || !data) {
      throw mapCycleError(error, 'Gagal menyimpan pengaturan siklus.')
    }

    return mapProfileRow(data as CycleProfileRow)
  },

  async listPeriods(familyId: string, memberId: string): Promise<CyclePeriod[]> {
    const { data, error } = await getSupabase()
      .from('cycle_periods')
      .select('*')
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .order('started_on', { ascending: false })

    if (error) {
      throw mapCycleError(error, 'Gagal memuat riwayat haid.')
    }

    return ((data ?? []) as CyclePeriodRow[]).map(mapPeriodRow)
  },

  async createPeriod(
    familyId: string,
    memberId: string,
    input: SaveCyclePeriodInput
  ): Promise<CyclePeriod> {
    const { data, error } = await getSupabase()
      .from('cycle_periods')
      .insert({
        family_id: familyId,
        member_id: memberId,
        started_on: input.startedOn,
        ended_on: input.endedOn,
        notes: input.notes?.trim() || null
      })
      .select('*')
      .single()

    if (error || !data) {
      throw mapCycleError(error, 'Gagal mencatat hari pertama haid.')
    }

    return mapPeriodRow(data as CyclePeriodRow)
  },

  async updatePeriod(
    familyId: string,
    memberId: string,
    periodId: string,
    patch: Partial<SaveCyclePeriodInput>
  ): Promise<CyclePeriod> {
    const updates: Record<string, unknown> = {}
    if (patch.startedOn !== undefined) updates.started_on = patch.startedOn
    if (patch.endedOn !== undefined) updates.ended_on = patch.endedOn
    if (patch.notes !== undefined) updates.notes = patch.notes?.trim() || null

    const { data, error } = await getSupabase()
      .from('cycle_periods')
      .update(updates)
      .eq('id', periodId)
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .select('*')
      .single()

    if (error || !data) {
      throw mapCycleError(error, 'Gagal memperbarui catatan haid.')
    }

    return mapPeriodRow(data as CyclePeriodRow)
  },

  async deletePeriod(familyId: string, memberId: string, periodId: string): Promise<void> {
    const { error } = await getSupabase()
      .from('cycle_periods')
      .delete()
      .eq('id', periodId)
      .eq('family_id', familyId)
      .eq('member_id', memberId)

    if (error) {
      throw mapCycleError(error, 'Gagal menghapus catatan haid.')
    }
  },

  async listDayLogs(familyId: string, memberId: string): Promise<CycleDayLog[]> {
    const { data, error } = await getSupabase()
      .from('cycle_day_logs')
      .select('*, cycle_day_symptoms(symptom)')
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .order('log_date', { ascending: false })

    if (error) {
      throw mapCycleError(error, 'Gagal memuat catatan gejala.')
    }

    return ((data ?? []) as CycleDayLogRow[]).map(mapDayLogRow)
  },

  async saveDayLog(
    familyId: string,
    memberId: string,
    input: SaveCycleDayLogInput
  ): Promise<CycleDayLog> {
    const { data, error } = await getSupabase().rpc('save_cycle_day_log', {
      p_family_id: familyId,
      p_member_id: memberId,
      p_log_date: input.logDate,
      p_flow: input.flow,
      p_pain_level: input.painLevel,
      p_mood: input.mood,
      p_notes: input.notes,
      p_symptoms: input.symptoms
    })

    if (error) {
      throw mapCycleError(error, 'Gagal menyimpan catatan gejala.')
    }

    const logId = typeof data === 'string' ? data : null
    if (!logId) {
      throw new Error('Catatan gejala tersimpan tetapi tidak dapat dibaca kembali. Muat ulang halaman.')
    }

    const { data: row, error: readError } = await getSupabase()
      .from('cycle_day_logs')
      .select('*, cycle_day_symptoms(symptom)')
      .eq('id', logId)
      .eq('family_id', familyId)
      .single()

    if (readError || !row) {
      throw mapCycleError(readError, 'Catatan gejala tersimpan tetapi gagal dibaca kembali.')
    }

    return mapDayLogRow(row as CycleDayLogRow)
  },

  async deleteDayLog(familyId: string, memberId: string, logId: string): Promise<void> {
    const { error } = await getSupabase()
      .from('cycle_day_logs')
      .delete()
      .eq('id', logId)
      .eq('family_id', familyId)
      .eq('member_id', memberId)

    if (error) {
      throw mapCycleError(error, 'Gagal menghapus catatan gejala.')
    }
  }
}
