import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Family, FamilyMember } from '../types/household'

const mockGetMyFamily = vi.fn()
const mockCreateFamily = vi.fn()
const mockUpdateFamily = vi.fn()
const mockListMembers = vi.fn()
const mockCreateMember = vi.fn()
const mockUpdateMember = vi.fn()
const mockSetMemberActive = vi.fn()

vi.mock('../repositories/householdRepository', () => ({
  householdRepository: {
    getMyFamily: () => mockGetMyFamily(),
    createFamily: (...args: unknown[]) => mockCreateFamily(...args),
    updateFamily: (...args: unknown[]) => mockUpdateFamily(...args),
    listMembers: (...args: unknown[]) => mockListMembers(...args),
    createMember: (...args: unknown[]) => mockCreateMember(...args),
    updateMember: (...args: unknown[]) => mockUpdateMember(...args),
    setMemberActive: (...args: unknown[]) => mockSetMemberActive(...args)
  }
}))

import { useHouseholdStore } from '../stores/household'

function sampleFamily(overrides: Partial<Family> = {}): Family {
  return {
    id: 'fam-1',
    ownerUserId: 'user-1',
    name: 'Keluarga Santoso',
    timezone: 'Asia/Jakarta',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

function sampleMember(overrides: Partial<FamilyMember> = {}): FamilyMember {
  return {
    id: 'mem-1',
    familyId: 'fam-1',
    displayName: 'Budi',
    relationship: 'Ayah',
    birthDate: '1990-04-12',
    avatarPath: null,
    isActive: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

describe('useHouseholdStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('memuat keluarga beserta pemisahan anggota aktif dan nonaktif', async () => {
    const family = sampleFamily()
    const active = sampleMember({ id: 'mem-1', displayName: 'Budi', isActive: true })
    const inactive = sampleMember({ id: 'mem-2', displayName: 'Tamu', isActive: false })

    mockGetMyFamily.mockResolvedValue(family)
    mockListMembers.mockResolvedValue([active, inactive])

    const store = useHouseholdStore()
    await store.loadHousehold()

    expect(store.loaded).toBe(true)
    expect(store.error).toBeNull()
    expect(store.hasFamily).toBe(true)
    expect(store.activeMembers).toHaveLength(1)
    expect(store.inactiveMembers).toHaveLength(1)
  })

  it('menyimpan pesan error dan tidak menandai loaded saat terjadi gangguan jaringan', async () => {
    mockGetMyFamily.mockRejectedValue(
      new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.')
    )

    const store = useHouseholdStore()
    await store.loadHousehold()

    expect(store.error).toContain('Tidak dapat terhubung ke server')
    expect(store.loaded).toBe(false)
    expect(store.hasFamily).toBe(false)
  })

  it('membuat keluarga baru beserta anggota pertama lewat setupFamily', async () => {
    const createdFamily = sampleFamily({ name: 'Keluarga Pratama', timezone: 'Asia/Makassar' })
    const firstMember = sampleMember({ displayName: 'Rina', relationship: 'Ibu' })

    mockCreateFamily.mockResolvedValue(createdFamily)
    mockCreateMember.mockResolvedValue(firstMember)

    const store = useHouseholdStore()
    await store.setupFamily(
      { name: 'Keluarga Pratama', timezone: 'Asia/Makassar' },
      { displayName: 'Rina', relationship: 'Ibu' }
    )

    expect(mockCreateFamily).toHaveBeenCalledWith({
      name: 'Keluarga Pratama',
      timezone: 'Asia/Makassar'
    })
    expect(mockCreateMember).toHaveBeenCalledWith('fam-1', {
      displayName: 'Rina',
      relationship: 'Ibu'
    })
    expect(store.hasFamily).toBe(true)
    expect(store.loaded).toBe(true)
    expect(store.activeMembers).toHaveLength(1)
  })

  it('mengubah profil keluarga, menambah, mengubah, dan menonaktifkan anggota', async () => {
    const store = useHouseholdStore()
    store.family = sampleFamily()
    store.loaded = true

    const updatedFamily = sampleFamily({ name: 'Keluarga Baru', timezone: 'Asia/Jayapura' })
    mockUpdateFamily.mockResolvedValue(updatedFamily)
    await store.saveFamily({ name: 'Keluarga Baru', timezone: 'Asia/Jayapura' })
    expect(store.family?.name).toBe('Keluarga Baru')

    const createdMember = sampleMember({ id: 'mem-10', displayName: 'Sari', relationship: 'Anak' })
    mockCreateMember.mockResolvedValue(createdMember)
    await store.addMember({ displayName: 'Sari', relationship: 'Anak' })
    expect(store.activeMembers).toHaveLength(1)

    const editedMember = sampleMember({
      id: 'mem-10',
      displayName: 'Sari Putri',
      relationship: 'Anak Pertama'
    })
    mockUpdateMember.mockResolvedValue(editedMember)
    await store.editMember('mem-10', { displayName: 'Sari Putri', relationship: 'Anak Pertama' })
    expect(store.activeMembers[0]?.displayName).toBe('Sari Putri')

    const archivedMember = sampleMember({
      id: 'mem-10',
      displayName: 'Sari Putri',
      isActive: false
    })
    mockSetMemberActive.mockResolvedValue(archivedMember)
    await store.toggleMemberActive('mem-10', false)
    expect(store.activeMembers).toHaveLength(0)
    expect(store.inactiveMembers).toHaveLength(1)
  })
})
