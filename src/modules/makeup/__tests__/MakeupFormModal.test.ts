import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import MakeupFormModal from '@/modules/makeup/components/MakeupFormModal.vue'
import { makeupAiService } from '@/modules/makeup/services/makeupAiService'
import type { SaveMakeupWithPhotoInput } from '@/modules/makeup/types/makeup'
import { prepareImageForAiVision } from '@/modules/pantry/services/pantryService'

vi.mock('@/modules/makeup/services/makeupAiService', () => ({
  makeupAiService: {
    scanProductPhotos: vi.fn()
  }
}))

vi.mock('@/modules/pantry/services/pantryService', () => ({
  prepareImageForAiVision: vi.fn()
}))

describe('MakeupFormModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('memvalidasi merek dan nama produk wajib diisi sebelum submit', async () => {
    const wrapper = mount(MakeupFormModal, {
      props: {
        open: true,
        familyId: 'fam-1',
        members: []
      }
    })

    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.text()).toContain('Nama merek wajib diisi.')
  })

  it('mengisi form otomatis dari hasil OCR AI dan tetap dapat diperbaiki user sebelum disimpan', async () => {
    vi.mocked(prepareImageForAiVision).mockResolvedValue({
      mimeType: 'image/jpeg',
      base64Data: 'ZmFrZS1pbWFnZS1kYXRh'
    })
    vi.mocked(makeupAiService.scanProductPhotos).mockResolvedValue({
      data: {
        draft: {
          brand: 'Maybelline',
          productName: 'Fit Me Matte + Poreless',
          shade: '128 Warm Nude',
          category: 'face',
          paoMonths: 12,
          expiresAt: '2028-05-31',
          batchCode: '72X401',
          ocrNotes: 'Merek, nama produk, PAO 12M, dan EXP 05/2028 terbaca.'
        }
      },
      meta: {
        action: 'makeup.scan_product',
        model: 'gemini-3.8-flash',
        remainingToday: 49
      }
    })

    const wrapper = mount(MakeupFormModal, {
      props: {
        open: true,
        familyId: 'fam-1',
        members: [
          {
            id: 'mem-wife',
            familyId: 'fam-1',
            displayName: 'Istri',
            relationship: 'Pasangan',
            birthDate: null,
            avatarPath: null,
            isActive: true,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-01T00:00:00Z'
          }
        ]
      }
    })

    const fileInput = wrapper.find('input[type="file"]')
    const fakeFile = new File(['abc'], 'foundation.jpg', { type: 'image/jpeg' })
    Object.defineProperty(fileInput.element, 'files', {
      value: [fakeFile],
      configurable: true
    })
    await fileInput.trigger('change')

    const scanBtn = wrapper
      .findAll('button')
      .find((btn) => btn.text().includes('Isi Otomatis dari Foto (AI)'))
    expect(scanBtn).toBeDefined()
    await scanBtn!.trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Merek, nama produk, PAO 12M, dan EXP 05/2028 terbaca.')

    // User memperbaiki nama produk yang terbaca dari AI sebelum menyimpan
    const productInput = wrapper.find('input[placeholder*="Fit Me Matte"]')
    expect((productInput.element as HTMLInputElement).value).toBe('Fit Me Matte + Poreless')
    await productInput.setValue('Fit Me Matte + Poreless Foundation')

    // User menandai kemasan sudah dibuka dengan tanggal spesifik
    const openedCheckbox = wrapper.find('input[type="checkbox"]')
    await openedCheckbox.setValue(true)
    const dateInputs = wrapper.findAll('input[type="date"]')
    // dateInputs[0] = expiresAt, dateInputs[1] = openedAt
    await dateInputs[1]!.setValue('2026-12-01')

    expect(wrapper.text()).toContain('Batas maksimal pakai:')
    expect(wrapper.text()).toContain('1 Des 2027')

    await wrapper.find('form').trigger('submit')

    const emitted = wrapper.emitted('submit')?.[0]?.[0] as SaveMakeupWithPhotoInput | undefined
    expect(emitted).toBeDefined()
    expect(emitted).toMatchObject({
      brand: 'Maybelline',
      productName: 'Fit Me Matte + Poreless Foundation',
      shade: '128 Warm Nude',
      category: 'face',
      paoMonths: 12,
      openedAt: '2026-12-01',
      expiresAt: '2028-05-31',
      batchCode: '72X401',
      sourceMode: 'ai_ocr'
    })
    expect(emitted?.newPhotoFile).toBe(fakeFile)
  })
})
