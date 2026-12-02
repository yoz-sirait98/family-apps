import { getSupabase } from '@/lib/supabase'
import type {
  BloodType,
  HealthMeasurement,
  HealthMeasurementInput,
  HealthMedication,
  HealthMedicationInput,
  HealthProfile,
  HealthProfileInput,
  HealthVaccination,
  HealthVaccinationInput,
  HealthVisit,
  HealthVisitInput
} from '@/modules/health/types/health'

interface HealthProfileRow {
  id: string
  family_id: string
  member_id: string
  blood_type: BloodType
  allergies: string | null
  conditions: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

interface HealthVaccinationRow {
  id: string
  family_id: string
  member_id: string
  vaccine_name: string
  dose_label: string | null
  administered_on: string | null
  next_due_on: string | null
  place: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

interface HealthMedicationRow {
  id: string
  family_id: string
  member_id: string
  name: string
  dose: string | null
  frequency: string | null
  purpose: string | null
  started_on: string | null
  ended_on: string | null
  is_active: boolean
  notes: string | null
  created_at: string
  updated_at: string
}

interface HealthMeasurementRow {
  id: string
  family_id: string
  member_id: string
  measured_on: string
  weight_kg: number | string | null
  height_cm: number | string | null
  systolic: number | null
  diastolic: number | null
  temperature_c: number | string | null
  notes: string | null
  created_at: string
  updated_at: string
}

interface HealthVisitRow {
  id: string
  family_id: string
  member_id: string
  visited_on: string
  place: string | null
  doctor_name: string | null
  reason: string | null
  diagnosis: string | null
  follow_up_on: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

function toNumberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function mapProfileRow(row: HealthProfileRow): HealthProfile {
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    bloodType: row.blood_type,
    allergies: row.allergies,
    conditions: row.conditions,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapVaccinationRow(row: HealthVaccinationRow): HealthVaccination {
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    vaccineName: row.vaccine_name,
    doseLabel: row.dose_label,
    administeredOn: row.administered_on,
    nextDueOn: row.next_due_on,
    place: row.place,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapMedicationRow(row: HealthMedicationRow): HealthMedication {
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    name: row.name,
    dose: row.dose,
    frequency: row.frequency,
    purpose: row.purpose,
    startedOn: row.started_on,
    endedOn: row.ended_on,
    isActive: row.is_active,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapMeasurementRow(row: HealthMeasurementRow): HealthMeasurement {
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    measuredOn: row.measured_on,
    weightKg: toNumberOrNull(row.weight_kg),
    heightCm: toNumberOrNull(row.height_cm),
    systolic: row.systolic,
    diastolic: row.diastolic,
    temperatureC: toNumberOrNull(row.temperature_c),
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapVisitRow(row: HealthVisitRow): HealthVisit {
  return {
    id: row.id,
    familyId: row.family_id,
    memberId: row.member_id,
    visitedOn: row.visited_on,
    place: row.place,
    doctorName: row.doctor_name,
    reason: row.reason,
    diagnosis: row.diagnosis,
    followUpOn: row.follow_up_on,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapHealthError(err: { code?: string; message?: string } | null, fallback: string): Error {
  if (!err) return new Error(fallback)
  if (err.code === '42P01') {
    return new Error(
      'Tabel modul kesehatan belum tersedia di database. Jalankan migration 009_health_module.sql di Supabase SQL Editor.'
    )
  }
  if (err.code === '42501') {
    return new Error('Anda tidak memiliki izin untuk mengakses data kesehatan keluarga ini.')
  }
  if (err.code === '23505') {
    return new Error('Catatan serupa sudah ada. Periksa data yang sudah tersimpan.')
  }
  return new Error(fallback)
}

function trimmedOrNull(value: string | null): string | null {
  return value?.trim() || null
}

export const healthRepository = {
  async getProfile(familyId: string, memberId: string): Promise<HealthProfile | null> {
    const { data, error } = await getSupabase()
      .from('health_profiles')
      .select('*')
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .maybeSingle()

    if (error) throw mapHealthError(error, 'Gagal memuat profil kesehatan.')
    return data ? mapProfileRow(data as HealthProfileRow) : null
  },

  async saveProfile(
    familyId: string,
    memberId: string,
    input: HealthProfileInput
  ): Promise<HealthProfile> {
    const { data, error } = await getSupabase()
      .from('health_profiles')
      .upsert(
        {
          family_id: familyId,
          member_id: memberId,
          blood_type: input.bloodType,
          allergies: trimmedOrNull(input.allergies),
          conditions: trimmedOrNull(input.conditions),
          notes: trimmedOrNull(input.notes)
        },
        { onConflict: 'family_id,member_id' }
      )
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal menyimpan profil kesehatan.')
    return mapProfileRow(data as HealthProfileRow)
  },

  async listVaccinations(familyId: string, memberId: string): Promise<HealthVaccination[]> {
    const { data, error } = await getSupabase()
      .from('health_vaccinations')
      .select('*')
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .order('next_due_on', { ascending: true, nullsFirst: false })
      .order('administered_on', { ascending: false })

    if (error) throw mapHealthError(error, 'Gagal memuat catatan imunisasi.')
    return ((data ?? []) as HealthVaccinationRow[]).map(mapVaccinationRow)
  },

  async createVaccination(
    familyId: string,
    memberId: string,
    input: HealthVaccinationInput
  ): Promise<HealthVaccination> {
    const { data, error } = await getSupabase()
      .from('health_vaccinations')
      .insert({
        family_id: familyId,
        member_id: memberId,
        vaccine_name: input.vaccineName.trim(),
        dose_label: trimmedOrNull(input.doseLabel),
        administered_on: input.administeredOn,
        next_due_on: input.nextDueOn,
        place: trimmedOrNull(input.place),
        notes: trimmedOrNull(input.notes)
      })
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal menyimpan catatan imunisasi.')
    return mapVaccinationRow(data as HealthVaccinationRow)
  },

  async updateVaccination(
    familyId: string,
    memberId: string,
    id: string,
    input: HealthVaccinationInput
  ): Promise<HealthVaccination> {
    const { data, error } = await getSupabase()
      .from('health_vaccinations')
      .update({
        vaccine_name: input.vaccineName.trim(),
        dose_label: trimmedOrNull(input.doseLabel),
        administered_on: input.administeredOn,
        next_due_on: input.nextDueOn,
        place: trimmedOrNull(input.place),
        notes: trimmedOrNull(input.notes)
      })
      .eq('id', id)
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal memperbarui catatan imunisasi.')
    return mapVaccinationRow(data as HealthVaccinationRow)
  },

  async deleteVaccination(familyId: string, memberId: string, id: string): Promise<void> {
    const { error } = await getSupabase()
      .from('health_vaccinations')
      .delete()
      .eq('id', id)
      .eq('family_id', familyId)
      .eq('member_id', memberId)

    if (error) throw mapHealthError(error, 'Gagal menghapus catatan imunisasi.')
  },

  async listMedications(familyId: string, memberId: string): Promise<HealthMedication[]> {
    const { data, error } = await getSupabase()
      .from('health_medications')
      .select('*')
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .order('is_active', { ascending: false })
      .order('started_on', { ascending: false, nullsFirst: false })

    if (error) throw mapHealthError(error, 'Gagal memuat catatan obat.')
    return ((data ?? []) as HealthMedicationRow[]).map(mapMedicationRow)
  },

  async createMedication(
    familyId: string,
    memberId: string,
    input: HealthMedicationInput
  ): Promise<HealthMedication> {
    const { data, error } = await getSupabase()
      .from('health_medications')
      .insert({
        family_id: familyId,
        member_id: memberId,
        name: input.name.trim(),
        dose: trimmedOrNull(input.dose),
        frequency: trimmedOrNull(input.frequency),
        purpose: trimmedOrNull(input.purpose),
        started_on: input.startedOn,
        ended_on: input.endedOn,
        is_active: input.isActive,
        notes: trimmedOrNull(input.notes)
      })
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal menyimpan catatan obat.')
    return mapMedicationRow(data as HealthMedicationRow)
  },

  async updateMedication(
    familyId: string,
    memberId: string,
    id: string,
    input: HealthMedicationInput
  ): Promise<HealthMedication> {
    const { data, error } = await getSupabase()
      .from('health_medications')
      .update({
        name: input.name.trim(),
        dose: trimmedOrNull(input.dose),
        frequency: trimmedOrNull(input.frequency),
        purpose: trimmedOrNull(input.purpose),
        started_on: input.startedOn,
        ended_on: input.endedOn,
        is_active: input.isActive,
        notes: trimmedOrNull(input.notes)
      })
      .eq('id', id)
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal memperbarui catatan obat.')
    return mapMedicationRow(data as HealthMedicationRow)
  },

  async deleteMedication(familyId: string, memberId: string, id: string): Promise<void> {
    const { error } = await getSupabase()
      .from('health_medications')
      .delete()
      .eq('id', id)
      .eq('family_id', familyId)
      .eq('member_id', memberId)

    if (error) throw mapHealthError(error, 'Gagal menghapus catatan obat.')
  },

  async listMeasurements(familyId: string, memberId: string): Promise<HealthMeasurement[]> {
    const { data, error } = await getSupabase()
      .from('health_measurements')
      .select('*')
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .order('measured_on', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) throw mapHealthError(error, 'Gagal memuat catatan pengukuran.')
    return ((data ?? []) as HealthMeasurementRow[]).map(mapMeasurementRow)
  },

  async createMeasurement(
    familyId: string,
    memberId: string,
    input: HealthMeasurementInput
  ): Promise<HealthMeasurement> {
    const { data, error } = await getSupabase()
      .from('health_measurements')
      .insert({
        family_id: familyId,
        member_id: memberId,
        measured_on: input.measuredOn,
        weight_kg: input.weightKg,
        height_cm: input.heightCm,
        systolic: input.systolic,
        diastolic: input.diastolic,
        temperature_c: input.temperatureC,
        notes: trimmedOrNull(input.notes)
      })
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal menyimpan catatan pengukuran.')
    return mapMeasurementRow(data as HealthMeasurementRow)
  },

  async updateMeasurement(
    familyId: string,
    memberId: string,
    id: string,
    input: HealthMeasurementInput
  ): Promise<HealthMeasurement> {
    const { data, error } = await getSupabase()
      .from('health_measurements')
      .update({
        measured_on: input.measuredOn,
        weight_kg: input.weightKg,
        height_cm: input.heightCm,
        systolic: input.systolic,
        diastolic: input.diastolic,
        temperature_c: input.temperatureC,
        notes: trimmedOrNull(input.notes)
      })
      .eq('id', id)
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal memperbarui catatan pengukuran.')
    return mapMeasurementRow(data as HealthMeasurementRow)
  },

  async deleteMeasurement(familyId: string, memberId: string, id: string): Promise<void> {
    const { error } = await getSupabase()
      .from('health_measurements')
      .delete()
      .eq('id', id)
      .eq('family_id', familyId)
      .eq('member_id', memberId)

    if (error) throw mapHealthError(error, 'Gagal menghapus catatan pengukuran.')
  },

  async listVisits(familyId: string, memberId: string): Promise<HealthVisit[]> {
    const { data, error } = await getSupabase()
      .from('health_visits')
      .select('*')
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .order('visited_on', { ascending: false })

    if (error) throw mapHealthError(error, 'Gagal memuat catatan kunjungan.')
    return ((data ?? []) as HealthVisitRow[]).map(mapVisitRow)
  },

  async createVisit(
    familyId: string,
    memberId: string,
    input: HealthVisitInput
  ): Promise<HealthVisit> {
    const { data, error } = await getSupabase()
      .from('health_visits')
      .insert({
        family_id: familyId,
        member_id: memberId,
        visited_on: input.visitedOn,
        place: trimmedOrNull(input.place),
        doctor_name: trimmedOrNull(input.doctorName),
        reason: trimmedOrNull(input.reason),
        diagnosis: trimmedOrNull(input.diagnosis),
        follow_up_on: input.followUpOn,
        notes: trimmedOrNull(input.notes)
      })
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal menyimpan catatan kunjungan.')
    return mapVisitRow(data as HealthVisitRow)
  },

  async updateVisit(
    familyId: string,
    memberId: string,
    id: string,
    input: HealthVisitInput
  ): Promise<HealthVisit> {
    const { data, error } = await getSupabase()
      .from('health_visits')
      .update({
        visited_on: input.visitedOn,
        place: trimmedOrNull(input.place),
        doctor_name: trimmedOrNull(input.doctorName),
        reason: trimmedOrNull(input.reason),
        diagnosis: trimmedOrNull(input.diagnosis),
        follow_up_on: input.followUpOn,
        notes: trimmedOrNull(input.notes)
      })
      .eq('id', id)
      .eq('family_id', familyId)
      .eq('member_id', memberId)
      .select('*')
      .single()

    if (error || !data) throw mapHealthError(error, 'Gagal memperbarui catatan kunjungan.')
    return mapVisitRow(data as HealthVisitRow)
  },

  async deleteVisit(familyId: string, memberId: string, id: string): Promise<void> {
    const { error } = await getSupabase()
      .from('health_visits')
      .delete()
      .eq('id', id)
      .eq('family_id', familyId)
      .eq('member_id', memberId)

    if (error) throw mapHealthError(error, 'Gagal menghapus catatan kunjungan.')
  }
}
