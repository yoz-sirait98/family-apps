import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { MakeupItem, SaveMakeupItemInput } from '@/modules/makeup/types/makeup'

let itemsDb: MakeupItem[] = []
let seq = 1

vi.mock('@/modules/makeup/repositories/makeupRepository', () => ({
  makeupRepository: {
    listByFamily: vi.fn(async () => [...itemsDb]),
    createItem: vi.fn(async (familyId: string, input: SaveMakeupItemInput) => {
      const created: MakeupItem = {
        id: `mk-${seq++}`,
        familyId,
        memberId: input.memberId ?? null,
        brand: input.brand,
        productName: input.productName,
        shade: input.shade ?? null,
        category: input.category,
        paoMonths: input.paoMonths ?? null,
        openedAt: input.openedAt ?? null,
        expiresAt: input.expiresAt ?? null,
        batchCode: input.batchCode ?? null,
        photoPath: input.photoPath ?? null,
        sourceMode: input.sourceMode ?? 'manual',
        status: 'active',
        notes: input.notes ?? null,
        createdAt: '2026-12-30T00:00:00Z',
        updatedAt: '2026-12-30T00:00:00Z'
      }
      itemsDb = [created, ...itemsDb]
      return created
    }),
    updateItem: vi.fn(async (_familyId: string, id: string, patch: Partial<MakeupItem>) => {
      const target = itemsDb.find((item) => item.id === id)
      if (!target) throw new Error('Not found')
      const updated: MakeupItem = { ...target, ...patch, updatedAt: '2026-12-30T01:00:00Z' }
      itemsDb = itemsDb.map((item) => (item.id === id ? updated : item))
      return updated
    }),
    deleteItem: vi.fn(async (_familyId: string, id: string) => {
      itemsDb = itemsDb.filter((item) => item.id !== id)
    })
  }
}))

vi.mock('@/modules/makeup/repositories/makeupStorageRepository', () => ({
  makeupStorageRepository: {
    uploadMakeupPhoto: vi.fn(),
    removeObjects: vi.fn(async () => undefined),
    createSignedUrls: vi.fn(async () => new Map())
  }
}))

import { useHouseholdStore } from '@/modules/household/stores/household'
import MakeupPage from '@/modules/makeup/pages/MakeupPage.vue'

describe('Makeup interactive UI flow', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    itemsDb = []
    seq = 1

    const household = useHouseholdStore()
    household.family = {
      id: '11111111-1111-4111-8111-111111111111',
      ownerUserId: 'user-1',
      name: 'Keluarga Harmoni',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
    household.members = [
      {
        id: 'mem-wife',
        familyId: '11111111-1111-4111-8111-111111111111',
        displayName: 'Istri',
        relationship: 'Pasangan',
        birthDate: null,
        avatarPath: null,
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      }
    ]
    household.loaded = true
  })

  it('menjalankan alur catat produk belum dibuka, tandai dibuka hari ini, filter, tandai habis, dan hapus', async () => {
    const wrapper = mount(MakeupPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Belum ada produk makeup tercatat')

    const addBtn = wrapper.findAll('button').find((b) => b.text().includes('Tambah Produk'))
    expect(addBtn).toBeDefined()
    await addBtn!.trigger('click')

    await wrapper.find('input[placeholder*="Wardah"]').setValue('Wardah')
    await wrapper.find('input[placeholder*="Fit Me Matte"]').setValue('Velvet Matte Lip Mousse')
    await wrapper.find('input[placeholder*="03 Velvet Rose"]').setValue('09 Ombre Charmer')

    const form = wrapper.find('.makeup-dialog form')
    await form.trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Wardah')
    expect(wrapper.text()).toContain('Velvet Matte Lip Mousse')
    expect(wrapper.text()).toContain('Belum dibuka · PAO 12M')

    // Klik cepat "Tandai dibuka hari ini"
    const openTodayBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('Tandai dibuka hari ini'))
    expect(openTodayBtn).toBeDefined()
    await openTodayBtn!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Aman · ±12 bln lagi')
    expect(wrapper.text()).not.toContain('Tandai dibuka hari ini')

    // Tandai habis -> berpindah ke tab Riwayat
    const finishedBtn = wrapper.findAll('button').find((b) => b.text().trim() === 'Habis')
    expect(finishedBtn).toBeDefined()
    await finishedBtn!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Tidak ada produk pada filter ini')

    const historyTab = wrapper.findAll('[role="tab"]').find((t) => t.text().includes('Riwayat'))
    await historyTab!.trigger('click')
    expect(wrapper.text()).toContain('Velvet Matte Lip Mousse')
    expect(wrapper.text()).toContain('Sudah habis')

    // Hapus permanen melalui ConfirmDialog
    const deleteBtn = wrapper.find('button[aria-label="Hapus Wardah Velvet Matte Lip Mousse"]')
    await deleteBtn.trigger('click')
    const confirmDeleteBtn = wrapper
      .findAll('.confirm-dialog button')
      .find((b) => b.text().includes('Ya, hapus'))
    expect(confirmDeleteBtn).toBeDefined()
    await confirmDeleteBtn!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Belum ada produk makeup tercatat')
  })
})
