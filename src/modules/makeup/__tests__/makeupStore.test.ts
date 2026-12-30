import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { makeupRepository } from '@/modules/makeup/repositories/makeupRepository'
import { makeupStorageRepository } from '@/modules/makeup/repositories/makeupStorageRepository'
import { useMakeupStore } from '@/modules/makeup/stores/makeup'
import type { MakeupItem } from '@/modules/makeup/types/makeup'

vi.mock('@/modules/makeup/repositories/makeupRepository', () => ({
  makeupRepository: {
    listByFamily: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn()
  }
}))

vi.mock('@/modules/makeup/repositories/makeupStorageRepository', () => ({
  makeupStorageRepository: {
    uploadMakeupPhoto: vi.fn(),
    removeObjects: vi.fn(),
    createSignedUrls: vi.fn()
  }
}))

function sampleItem(overrides: Partial<MakeupItem> = {}): MakeupItem {
  return {
    id: 'mk-1',
    familyId: 'fam-1',
    memberId: 'mem-1',
    brand: 'Somethinc',
    productName: 'Copy Paste Tinted Sunscreen',
    shade: 'Alter',
    category: 'sunscreen',
    paoMonths: 12,
    openedAt: null,
    expiresAt: '2028-05-31',
    batchCode: null,
    photoPath: null,
    sourceMode: 'ai_ocr',
    status: 'active',
    notes: null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    ...overrides
  }
}

describe('useMakeupStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    const household = useHouseholdStore()
    household.family = {
      id: 'fam-1',
      ownerUserId: 'user-1',
      name: 'Keluarga Kami',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
    vi.mocked(makeupStorageRepository.createSignedUrls).mockResolvedValue(new Map())
  })

  it('memuat koleksi makeup dan menyegarkan signed URL foto', async () => {
    const item = sampleItem({ photoPath: 'fam-1/mk-1/photo.webp' })
    vi.mocked(makeupRepository.listByFamily).mockResolvedValue([item])
    vi.mocked(makeupStorageRepository.createSignedUrls).mockResolvedValue(
      new Map([['fam-1/mk-1/photo.webp', 'https://example.test/signed-photo']])
    )

    const store = useMakeupStore()
    await store.loadAll()

    expect(store.loaded).toBe(true)
    expect(store.items).toHaveLength(1)
    expect(store.unopenedItems).toHaveLength(1)
    expect(store.photoUrls['fam-1/mk-1/photo.webp']).toBe('https://example.test/signed-photo')
  })

  it('menandai produk dibuka hari ini dan memperbarui state store', async () => {
    const initial = sampleItem({ openedAt: null })
    const opened = sampleItem({ openedAt: '2026-12-30' })
    vi.mocked(makeupRepository.listByFamily).mockResolvedValue([initial])
    vi.mocked(makeupRepository.updateItem).mockResolvedValue(opened)

    const store = useMakeupStore()
    await store.loadAll()
    await store.markOpenedToday('mk-1')

    expect(makeupRepository.updateItem).toHaveBeenCalledWith(
      'fam-1',
      'mk-1',
      expect.objectContaining({ openedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
    )
    expect(store.unopenedItems).toHaveLength(0)
    expect(store.items[0]?.openedAt).toBe('2026-12-30')
  })

  it('memindahkan produk ke riwayat dan menghapus item beserta foto', async () => {
    const initial = sampleItem({ photoPath: 'fam-1/mk-1/photo.webp' })
    const finished = sampleItem({ photoPath: 'fam-1/mk-1/photo.webp', status: 'finished' })
    vi.mocked(makeupRepository.listByFamily).mockResolvedValue([initial])
    vi.mocked(makeupRepository.updateItem).mockResolvedValue(finished)
    vi.mocked(makeupRepository.deleteItem).mockResolvedValue()
    vi.mocked(makeupStorageRepository.removeObjects).mockResolvedValue()

    const store = useMakeupStore()
    await store.loadAll()
    await store.markStatus('mk-1', 'finished')

    expect(store.activeItems).toHaveLength(0)
    expect(store.historyItems).toHaveLength(1)

    await store.removeItem(finished)
    expect(makeupRepository.deleteItem).toHaveBeenCalledWith('fam-1', 'mk-1')
    expect(makeupStorageRepository.removeObjects).toHaveBeenCalledWith(['fam-1/mk-1/photo.webp'])
    expect(store.items).toHaveLength(0)
  })
})
