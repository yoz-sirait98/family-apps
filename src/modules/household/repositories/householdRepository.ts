import { getSupabase } from '@/lib/supabase'
import type {
  CreateFamilyInput,
  CreateMemberInput,
  Family,
  FamilyMember,
  UpdateFamilyInput,
  UpdateMemberInput
} from '@/modules/household/types/household'

interface FamilyRow {
  id: string
  owner_user_id: string
  name: string
  timezone: string
  created_at: string
  updated_at: string
}

interface FamilyMemberRow {
  id: string
  family_id: string
  display_name: string
  relationship: string | null
  birth_date: string | null
  avatar_path: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

interface PostgrestLikeError {
  code?: string
  message?: string
}

const FAMILY_COLUMNS = 'id, owner_user_id, name, timezone, created_at, updated_at'
const MEMBER_COLUMNS =
  'id, family_id, display_name, relationship, birth_date, avatar_path, is_active, created_at, updated_at'

function mapFamilyRow(row: FamilyRow): Family {
  return {
    id: row.id,
    ownerUserId: row.owner_user_id,
    name: row.name,
    timezone: row.timezone,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapMemberRow(row: FamilyMemberRow): FamilyMember {
  return {
    id: row.id,
    familyId: row.family_id,
    displayName: row.display_name,
    relationship: row.relationship,
    birthDate: row.birth_date,
    avatarPath: row.avatar_path,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function isNetworkFailure(message: string): boolean {
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(message)
}

export function mapHouseholdRepositoryError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error && /belum dikonfigurasi/i.test(error.message)) {
    return new Error('Layanan database belum dikonfigurasi. Periksa pengaturan environment aplikasi.')
  }

  const candidate = error as PostgrestLikeError | null
  const code = typeof candidate?.code === 'string' ? candidate.code : ''
  const rawMessage = typeof candidate?.message === 'string' ? candidate.message : ''

  if (isNetworkFailure(rawMessage)) {
    return new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.')
  }

  if (code === '23505') {
    return new Error('Data sudah terdaftar. Muat ulang halaman lalu periksa kembali.')
  }

  if (code === '23514' || code === '22007' || code === '22P02') {
    return new Error('Data yang dimasukkan belum sesuai format yang diminta.')
  }

  if (code === '42501' || code === 'PGRST301') {
    return new Error('Sesi Anda tidak memiliki izin atau telah berakhir. Silakan masuk kembali.')
  }

  if (code === 'PGRST116') {
    return new Error('Data tidak ditemukan atau sudah berubah. Muat ulang halaman.')
  }

  return new Error(fallbackMessage)
}

async function runQuery<T>(
  operation: () => PromiseLike<{ data: T; error: PostgrestLikeError | null }>,
  fallbackMessage: string
): Promise<{ data: T; error: PostgrestLikeError | null }> {
  try {
    return await operation()
  } catch (err) {
    throw mapHouseholdRepositoryError(err, fallbackMessage)
  }
}

export const householdRepository = {
  async getMyFamily(): Promise<Family | null> {
    const { data, error } = await runQuery(
      () => getSupabase().from('families').select(FAMILY_COLUMNS).maybeSingle(),
      'Gagal memuat profil keluarga.'
    )

    if (error) {
      throw mapHouseholdRepositoryError(error, 'Gagal memuat profil keluarga.')
    }

    return data ? mapFamilyRow(data as FamilyRow) : null
  },

  async createFamily(input: CreateFamilyInput): Promise<Family> {
    const name = input.name.trim()
    const timezone = input.timezone.trim() || 'Asia/Jakarta'

    if (!name) {
      throw new Error('Nama keluarga wajib diisi.')
    }

    const client = getSupabase()
    let ownerUserId = input.ownerUserId?.trim()

    if (!ownerUserId) {
      let userId: string | undefined
      try {
        const { data: authData, error: authError } = await client.auth.getSession()
        if (!authError) {
          userId = authData.session?.user?.id
        }
      } catch (err) {
        throw mapHouseholdRepositoryError(err, 'Gagal memeriksa sesi pengguna.')
      }

      if (!userId) {
        throw new Error('Sesi pengguna tidak ditemukan. Silakan masuk kembali.')
      }
      ownerUserId = userId
    }

    const { data, error } = await runQuery(
      () =>
        client
          .from('families')
          .insert({
            owner_user_id: ownerUserId,
            name,
            timezone
          })
          .select(FAMILY_COLUMNS)
          .single(),
      'Gagal membuat profil keluarga.'
    )

    if (error) {
      if (error.code === '23505') {
        throw new Error('Akun ini sudah memiliki profil keluarga. Muat ulang halaman untuk melanjutkan.')
      }
      throw mapHouseholdRepositoryError(error, 'Gagal membuat profil keluarga.')
    }

    const createdRow = data as FamilyRow

    // Safe under both migration 001 (no trigger yet) and migration 002 (trigger creates app_settings).
    const { error: settingsError } = await runQuery(
      () =>
        client
          .from('app_settings')
          .upsert({ family_id: createdRow.id }, { onConflict: 'family_id', ignoreDuplicates: true }),
      'Gagal menyiapkan pengaturan awal keluarga.'
    )

    if (settingsError) {
      throw mapHouseholdRepositoryError(settingsError, 'Gagal menyiapkan pengaturan awal keluarga.')
    }

    return mapFamilyRow(createdRow)
  },

  async updateFamily(familyId: string, input: UpdateFamilyInput): Promise<Family> {
    const name = input.name.trim()
    const timezone = input.timezone.trim() || 'Asia/Jakarta'

    if (!name) {
      throw new Error('Nama keluarga wajib diisi.')
    }

    const { data, error } = await runQuery(
      () =>
        getSupabase()
          .from('families')
          .update({ name, timezone })
          .eq('id', familyId)
          .select(FAMILY_COLUMNS)
          .single(),
      'Gagal menyimpan perubahan profil keluarga.'
    )

    if (error) {
      throw mapHouseholdRepositoryError(error, 'Gagal menyimpan perubahan profil keluarga.')
    }

    return mapFamilyRow(data as FamilyRow)
  },

  async listMembers(familyId: string): Promise<FamilyMember[]> {
    const { data, error } = await runQuery(
      () =>
        getSupabase()
          .from('family_members')
          .select(MEMBER_COLUMNS)
          .eq('family_id', familyId)
          .order('is_active', { ascending: false })
          .order('created_at', { ascending: true }),
      'Gagal memuat daftar anggota keluarga.'
    )

    if (error) {
      throw mapHouseholdRepositoryError(error, 'Gagal memuat daftar anggota keluarga.')
    }

    return ((data ?? []) as FamilyMemberRow[]).map(mapMemberRow)
  },

  async createMember(familyId: string, input: CreateMemberInput): Promise<FamilyMember> {
    const displayName = input.displayName.trim()
    if (!displayName) {
      throw new Error('Nama anggota keluarga wajib diisi.')
    }

    const relationship = normalizeOptionalText(input.relationship)
    const birthDate = normalizeOptionalText(input.birthDate)

    const { data, error } = await runQuery(
      () =>
        getSupabase()
          .from('family_members')
          .insert({
            family_id: familyId,
            display_name: displayName,
            relationship,
            birth_date: birthDate
          })
          .select(MEMBER_COLUMNS)
          .single(),
      'Gagal menambahkan anggota keluarga.'
    )

    if (error) {
      throw mapHouseholdRepositoryError(error, 'Gagal menambahkan anggota keluarga.')
    }

    return mapMemberRow(data as FamilyMemberRow)
  },

  async updateMember(memberId: string, input: UpdateMemberInput): Promise<FamilyMember> {
    const displayName = input.displayName.trim()
    if (!displayName) {
      throw new Error('Nama anggota keluarga wajib diisi.')
    }

    const relationship = normalizeOptionalText(input.relationship)
    const birthDate = normalizeOptionalText(input.birthDate)

    // Never include family_id in updates; migration 002 enforces immutability via trigger.
    const { data, error } = await runQuery(
      () =>
        getSupabase()
          .from('family_members')
          .update({
            display_name: displayName,
            relationship,
            birth_date: birthDate
          })
          .eq('id', memberId)
          .select(MEMBER_COLUMNS)
          .single(),
      'Gagal memperbarui data anggota keluarga.'
    )

    if (error) {
      throw mapHouseholdRepositoryError(error, 'Gagal memperbarui data anggota keluarga.')
    }

    return mapMemberRow(data as FamilyMemberRow)
  },

  async setMemberActive(memberId: string, isActive: boolean): Promise<FamilyMember> {
    const fallback = isActive
      ? 'Gagal mengaktifkan kembali anggota keluarga.'
      : 'Gagal menonaktifkan anggota keluarga.'

    // Soft-archive preserves foreign-key references from workout sessions.
    const { data, error } = await runQuery(
      () =>
        getSupabase()
          .from('family_members')
          .update({ is_active: isActive })
          .eq('id', memberId)
          .select(MEMBER_COLUMNS)
          .single(),
      fallback
    )

    if (error) {
      throw mapHouseholdRepositoryError(error, fallback)
    }

    return mapMemberRow(data as FamilyMemberRow)
  }
}
