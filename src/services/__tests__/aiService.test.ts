import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockInvoke = vi.fn()
let mockConfigured = true

vi.mock('@/lib/supabase', () => ({
  get isSupabaseConfigured() {
    return mockConfigured
  },
  getSupabase: () => {
    if (!mockConfigured) {
      throw new Error('Supabase belum dikonfigurasi.')
    }
    return {
      functions: {
        invoke: mockInvoke
      }
    }
  }
}))

import { AiServiceError, aiService, mapAiError } from '../aiService'

const FAMILY_ID = '11111111-1111-4111-8111-111111111111'

function setOnline(online: boolean): void {
  Object.defineProperty(window.navigator, 'onLine', {
    value: online,
    configurable: true
  })
}

describe('aiService', () => {
  beforeEach(() => {
    mockConfigured = true
    setOnline(true)
    vi.clearAllMocks()
  })

  afterEach(() => {
    setOnline(true)
  })

  it('memanggil ai-gateway dan mengembalikan data beserta meta', async () => {
    mockInvoke.mockResolvedValue({
      data: {
        data: {
          ok: true,
          provider: 'gemini',
          configured: true,
          model: 'gemini-2.5-flash',
          dailyLimit: 50,
          usedToday: 2,
          remainingToday: 48
        },
        meta: {
          action: 'system.health',
          model: 'gemini-2.5-flash',
          remainingToday: 48
        }
      },
      error: null
    })

    const result = await aiService.checkHealth(FAMILY_ID)

    expect(mockInvoke).toHaveBeenCalledWith('ai-gateway', {
      body: {
        familyId: FAMILY_ID,
        action: 'system.health',
        payload: {}
      }
    })
    expect(result.data.ok).toBe(true)
    expect(result.meta.remainingToday).toBe(48)
  })

  it('menolak permintaan dengan kode OFFLINE saat perangkat tidak terhubung internet', async () => {
    setOnline(false)

    await expect(aiService.checkHealth(FAMILY_ID)).rejects.toMatchObject({
      name: 'AiServiceError',
      code: 'OFFLINE'
    })
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('menolak permintaan dengan kode NOT_CONFIGURED saat Supabase belum dikonfigurasi', async () => {
    mockConfigured = false

    await expect(aiService.checkHealth(FAMILY_ID)).rejects.toMatchObject({
      name: 'AiServiceError',
      code: 'NOT_CONFIGURED'
    })
    expect(mockInvoke).not.toHaveBeenCalled()
  })

  it('memetakan FunctionsHttpError 429 dengan pesan server DAILY_LIMIT_EXCEEDED', async () => {
    const httpError = {
      name: 'FunctionsHttpError',
      message: 'Edge Function returned a non-2xx status code',
      context: {
        status: 429,
        json: async () => ({
          error: {
            code: 'DAILY_LIMIT_EXCEEDED',
            message: 'Batas pemakaian AI harian (50 permintaan) sudah tercapai. Coba lagi besok.'
          }
        })
      }
    }
    mockInvoke.mockResolvedValue({ data: null, error: httpError })

    await expect(aiService.invoke(FAMILY_ID, 'recipes.generate_from_pantry')).rejects.toMatchObject({
      code: 'DAILY_LIMIT_EXCEEDED',
      status: 429,
      message: 'Batas pemakaian AI harian (50 permintaan) sudah tercapai. Coba lagi besok.'
    })
  })

  it('memetakan FunctionsFetchError ke NETWORK_ERROR bahasa Indonesia', async () => {
    const err = await mapAiError({ name: 'FunctionsFetchError', message: 'Failed to send a request' })
    expect(err).toBeInstanceOf(AiServiceError)
    expect(err.code).toBe('NETWORK_ERROR')
    expect(err.message).toContain('koneksi internet')
  })

  it('menyembunyikan detail sensitif pada error tak dikenal', async () => {
    const err = await mapAiError(new Error('GEMINI_API_KEY=AIzaSecretValue failed'))
    expect(err.code).toBe('UNKNOWN')
    expect(err.message).toBe('Gagal memproses permintaan AI. Coba lagi beberapa saat.')
    expect(err.message).not.toContain('AIzaSecretValue')
  })
})
