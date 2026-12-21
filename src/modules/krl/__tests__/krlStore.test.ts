import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { mapKrlError } from '@/modules/krl/repositories/krlErrorMapper'
import { krlFavoriteRepository } from '@/modules/krl/repositories/krlFavoriteRepository'
import { useKrlStore } from '@/modules/krl/stores/krl'
import { MONDAY, makeFavorite } from './fixtures'

vi.mock('@/modules/krl/repositories/krlFavoriteRepository', () => ({
  krlFavoriteRepository: {
    listByFamily: vi.fn(),
    saveFavorite: vi.fn(),
    deleteFavorite: vi.fn()
  }
}))

const FAMILY_ID = '11111111-1111-1111-1111-111111111111'

function seedFamily(): void {
  const household = useHouseholdStore()
  household.family = {
    id: FAMILY_ID,
    ownerUserId: 'user-1',
    name: 'Keluarga Harmoni',
    timezone: 'Asia/Jakarta',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z'
  }
}

describe('useKrlStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('memuat data jadwal dan membangun indeks', async () => {
    const store = useKrlStore()
    expect(store.timetableLoaded).toBe(false)

    await store.loadTimetable()

    expect(store.timetableLoaded).toBe(true)
    expect(store.timetableError).toBeNull()
    expect(store.lines).toHaveLength(6)
    expect(store.stations).toHaveLength(94)
    expect(store.timetableIndex?.stationById.get('MRI')?.name).toBe('MANGGARAI')
    expect(store.meta?.dayType).toBe('weekday')

    await store.loadTimetable()
    expect(store.timetableLoaded).toBe(true)
  })

  it('tidak memanggil repository rute tersimpan bila keluarga belum siap', async () => {
    const store = useKrlStore()
    await store.ensureLoaded()

    expect(store.timetableLoaded).toBe(true)
    expect(krlFavoriteRepository.listByFamily).not.toHaveBeenCalled()
    expect(store.favoritesLoaded).toBe(false)
  })

  it('memuat rute tersimpan milik keluarga dan mencegah duplikasi saat menyimpan pasangan yang sama', async () => {
    seedFamily()
    const store = useKrlStore()
    const initial = makeFavorite({
      id: 'fav-1',
      familyId: FAMILY_ID,
      originStationId: 'MRI',
      destinationStationId: 'BOO'
    })
    vi.mocked(krlFavoriteRepository.listByFamily).mockResolvedValue([initial])

    await store.ensureLoaded()

    expect(store.favorites).toHaveLength(1)
    expect(store.findFavorite('MRI', 'BOO')?.id).toBe('fav-1')

    const updated = makeFavorite({
      id: 'fav-1',
      familyId: FAMILY_ID,
      originStationId: 'MRI',
      destinationStationId: 'BOO',
      label: 'Kantor Ayah'
    })
    vi.mocked(krlFavoriteRepository.saveFavorite).mockResolvedValue(updated)
    await store.saveFavorite('MRI', 'BOO', 'Kantor Ayah')

    expect(krlFavoriteRepository.saveFavorite).toHaveBeenCalledWith(FAMILY_ID, {
      originStationId: 'MRI',
      destinationStationId: 'BOO',
      label: 'Kantor Ayah'
    })
    expect(store.favorites).toHaveLength(1)
    expect(store.findFavorite('MRI', 'BOO')?.label).toBe('Kantor Ayah')

    const second = makeFavorite({
      id: 'fav-2',
      familyId: FAMILY_ID,
      originStationId: 'BOO',
      destinationStationId: 'BKS'
    })
    vi.mocked(krlFavoriteRepository.saveFavorite).mockResolvedValue(second)
    await store.saveFavorite('BOO', 'BKS')
    expect(store.favorites).toHaveLength(2)
  })

  it('menghapus rute tersimpan dari daftar setelah repository berhasil', async () => {
    seedFamily()
    const store = useKrlStore()
    vi.mocked(krlFavoriteRepository.listByFamily).mockResolvedValue([
      makeFavorite({ id: 'fav-1', familyId: FAMILY_ID }),
      makeFavorite({
        id: 'fav-2',
        familyId: FAMILY_ID,
        originStationId: 'AA',
        destinationStationId: 'DD'
      })
    ])
    vi.mocked(krlFavoriteRepository.deleteFavorite).mockResolvedValue(undefined)

    await store.loadFavorites()
    await store.deleteFavorite('fav-1')

    expect(krlFavoriteRepository.deleteFavorite).toHaveBeenCalledWith(FAMILY_ID, 'fav-1')
    expect(store.favorites.map((entry) => entry.id)).toEqual(['fav-2'])
  })

  it('menyimpan pesan error yang bisa ditindaklanjuti saat tabel belum ada', async () => {
    seedFamily()
    const store = useKrlStore()
    vi.mocked(krlFavoriteRepository.listByFamily).mockRejectedValue(
      mapKrlError({ code: '42P01' }, 'Gagal memuat rute tersimpan.')
    )

    await store.loadFavorites()

    expect(store.favoritesError).toContain('migration 011_krl_module.sql')
    expect(store.favoritesLoaded).toBe(false)

    // ensureLoaded tidak mengulang otomatis setelah error; halaman menawarkan tombol coba lagi.
    await store.ensureLoaded()
    expect(krlFavoriteRepository.listByFamily).toHaveBeenCalledTimes(1)
  })

  it('meneruskan error penyimpanan agar halaman bisa menampilkan toast', async () => {
    seedFamily()
    const store = useKrlStore()
    vi.mocked(krlFavoriteRepository.saveFavorite).mockRejectedValue(
      new Error('Rute ini sudah tersimpan untuk keluarga Anda.')
    )

    await expect(store.saveFavorite('MRI', 'BOO')).rejects.toThrow(
      'Rute ini sudah tersimpan untuk keluarga Anda.'
    )
    expect(store.favoriteSaving).toBe(false)
  })

  it('menyimpan pilihan pencarian terakhir di store dan menghapusnya saat reset', () => {
    const store = useKrlStore()
    expect(store.selection).toBeNull()

    store.selection = {
      originStationId: 'MRI',
      destinationStationId: 'BOO',
      dateIso: MONDAY,
      afterSec: 25200
    }
    expect(store.selection?.originStationId).toBe('MRI')

    store.reset()
    expect(store.selection).toBeNull()
  })

  it('memetakan kode error Supabase ke pesan yang sesuai', () => {
    expect(mapKrlError({ code: '42P01' }, 'fallback').message).toContain('migration 011_krl_module.sql')
    expect(mapKrlError({ code: 'PGRST205' }, 'fallback').message).toContain('migration 011_krl_module.sql')
    expect(mapKrlError({ code: '42501' }, 'fallback').message).toContain('tidak memiliki izin')
    expect(mapKrlError({ code: '23514' }, 'fallback').message).toContain('validasi')
    expect(mapKrlError({ code: '23505' }, 'fallback').message).toContain('sudah tersimpan')
    expect(mapKrlError({ code: '99999' }, 'pesan cadangan').message).toBe('pesan cadangan')
    expect(mapKrlError(null, 'pesan cadangan').message).toBe('pesan cadangan')
  })
})
