import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGetSession = vi.fn()
const mockFrom = vi.fn()

vi.mock('@/lib/supabase', () => ({
  getSupabase: () => ({
    auth: {
      getSession: mockGetSession
    },
    from: mockFrom
  })
}))

import { householdRepository } from '../repositories/householdRepository'

describe('householdRepository', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('createFamily mengisi owner_user_id dan menjalankan upsert app_settings yang aman untuk 001 maupun 002', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'owner-123' } } },
      error: null
    })

    const mockFamilySingle = vi.fn().mockResolvedValue({
      data: {
        id: 'fam-99',
        owner_user_id: 'owner-123',
        name: 'Keluarga Budi',
        timezone: 'Asia/Jakarta',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z'
      },
      error: null
    })
    const mockFamilyInsert = vi.fn().mockReturnValue({
      select: () => ({ single: mockFamilySingle })
    })
    const mockSettingsUpsert = vi.fn().mockResolvedValue({ data: null, error: null })

    mockFrom.mockImplementation((table: string) => {
      if (table === 'families') {
        return { insert: mockFamilyInsert }
      }
      if (table === 'app_settings') {
        return { upsert: mockSettingsUpsert }
      }
      throw new Error(`Unexpected table: ${table}`)
    })

    const result = await householdRepository.createFamily({
      name: '  Keluarga Budi  ',
      timezone: 'Asia/Jakarta'
    })

    expect(mockFamilyInsert).toHaveBeenCalledWith({
      owner_user_id: 'owner-123',
      name: 'Keluarga Budi',
      timezone: 'Asia/Jakarta'
    })
    expect(mockSettingsUpsert).toHaveBeenCalledWith(
      { family_id: 'fam-99' },
      { onConflict: 'family_id', ignoreDuplicates: true }
    )
    expect(result.ownerUserId).toBe('owner-123')
    expect(result.name).toBe('Keluarga Budi')
  })

  it('updateMember dan setMemberActive tidak pernah mengirim kolom family_id', async () => {
    const mockSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'mem-1',
        family_id: 'fam-99',
        display_name: 'Ayah',
        relationship: 'Kepala Keluarga',
        birth_date: null,
        avatar_path: null,
        is_active: false,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z'
      },
      error: null
    })
    const mockUpdate = vi.fn().mockReturnValue({
      eq: () => ({ select: () => ({ single: mockSingle }) })
    })

    mockFrom.mockReturnValue({ update: mockUpdate })

    await householdRepository.updateMember('mem-1', {
      displayName: 'Ayah',
      relationship: 'Kepala Keluarga',
      birthDate: ''
    })
    expect(mockUpdate).toHaveBeenNthCalledWith(1, {
      display_name: 'Ayah',
      relationship: 'Kepala Keluarga',
      birth_date: null
    })
    expect(mockUpdate.mock.calls[0]?.[0]).not.toHaveProperty('family_id')

    await householdRepository.setMemberActive('mem-1', false)
    expect(mockUpdate).toHaveBeenNthCalledWith(2, { is_active: false })
    expect(mockUpdate.mock.calls[1]?.[0]).not.toHaveProperty('family_id')
  })
})
