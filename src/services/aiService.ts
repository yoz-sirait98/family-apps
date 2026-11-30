import { getSupabase, isSupabaseConfigured } from '@/lib/supabase'

export type AiErrorCode =
  | 'OFFLINE'
  | 'NOT_CONFIGURED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'DAILY_LIMIT_EXCEEDED'
  | 'AI_NOT_CONFIGURED'
  | 'AI_TIMEOUT'
  | 'AI_PROVIDER_RATE_LIMITED'
  | 'AI_PROVIDER_ERROR'
  | 'NETWORK_ERROR'
  | 'UNKNOWN'

export class AiServiceError extends Error {
  readonly code: AiErrorCode
  readonly status?: number

  constructor(message: string, code: AiErrorCode = 'UNKNOWN', status?: number) {
    super(message)
    this.name = 'AiServiceError'
    this.code = code
    this.status = status
  }
}

export interface AiGatewayMeta {
  action: string
  model: string
  remainingToday: number
}

export interface AiGatewayResult<T> {
  data: T
  meta: AiGatewayMeta
}

export interface AiHealthData {
  ok: boolean
  provider: string
  configured: boolean
  model: string
  dailyLimit: number
  usedToday: number
  remainingToday: number
}

interface GatewayErrorPayload {
  error?: {
    code?: string
    message?: string
  }
}

interface GatewaySuccessPayload<T> {
  data?: T
  meta?: AiGatewayMeta
  error?: {
    code?: string
    message?: string
  }
}

const KNOWN_CODES: ReadonlySet<AiErrorCode> = new Set([
  'OFFLINE',
  'NOT_CONFIGURED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'DAILY_LIMIT_EXCEEDED',
  'AI_NOT_CONFIGURED',
  'AI_TIMEOUT',
  'AI_PROVIDER_RATE_LIMITED',
  'AI_PROVIDER_ERROR',
  'NETWORK_ERROR',
  'UNKNOWN'
])

function toKnownCode(raw?: string): AiErrorCode {
  if (raw && KNOWN_CODES.has(raw as AiErrorCode)) {
    return raw as AiErrorCode
  }
  return 'UNKNOWN'
}

export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

async function extractHttpErrorPayload(
  context: unknown
): Promise<{ status?: number; payload?: GatewayErrorPayload }> {
  if (!context || typeof context !== 'object') {
    return {}
  }

  const candidate = context as {
    status?: number
    json?: () => Promise<unknown>
    clone?: () => { status?: number; json?: () => Promise<unknown> }
  }

  const target = typeof candidate.clone === 'function' ? candidate.clone() : candidate
  const status = typeof target.status === 'number' ? target.status : candidate.status

  if (typeof target.json === 'function') {
    try {
      const json = (await target.json()) as GatewayErrorPayload
      return { status, payload: json }
    } catch {
      return { status }
    }
  }

  return { status }
}

export async function mapAiError(error: unknown): Promise<AiServiceError> {
  if (error instanceof AiServiceError) {
    return error
  }

  if (isBrowserOffline()) {
    return new AiServiceError(
      'Fitur AI memerlukan koneksi internet. Anda tetap bisa memakai fitur manual saat offline.',
      'OFFLINE'
    )
  }

  if (!isSupabaseConfigured) {
    return new AiServiceError(
      'Supabase belum dikonfigurasi. Fitur AI belum dapat digunakan.',
      'NOT_CONFIGURED'
    )
  }

  if (error && typeof error === 'object') {
    const errObj = error as { name?: string; message?: string; context?: unknown }

    if (errObj.name === 'FunctionsHttpError') {
      const { status, payload } = await extractHttpErrorPayload(errObj.context)
      const serverCode = toKnownCode(payload?.error?.code)
      const serverMessage = payload?.error?.message?.trim()

      if (serverMessage) {
        return new AiServiceError(serverMessage, serverCode, status)
      }

      if (status === 401) {
        return new AiServiceError(
          'Sesi login sudah berakhir. Masuk kembali untuk menggunakan fitur AI.',
          'UNAUTHORIZED',
          401
        )
      }
      if (status === 403) {
        return new AiServiceError('Anda tidak memiliki akses ke keluarga ini.', 'FORBIDDEN', 403)
      }
      if (status === 429) {
        return new AiServiceError(
          'Batas pemakaian AI sementara tercapai. Coba lagi beberapa saat.',
          'DAILY_LIMIT_EXCEEDED',
          429
        )
      }
      if (status === 503) {
        return new AiServiceError(
          'Layanan AI belum dikonfigurasi di server.',
          'AI_NOT_CONFIGURED',
          503
        )
      }
      if (status === 504) {
        return new AiServiceError(
          'Permintaan AI terlalu lama diproses. Coba lagi sebentar.',
          'AI_TIMEOUT',
          504
        )
      }
      return new AiServiceError(
        'Layanan AI sedang mengalami gangguan. Coba lagi beberapa saat.',
        'AI_PROVIDER_ERROR',
        status
      )
    }

    if (
      errObj.name === 'FunctionsFetchError' ||
      errObj.name === 'FunctionsRelayError' ||
      /failed to fetch|networkerror/i.test(errObj.message ?? '')
    ) {
      return new AiServiceError(
        'Tidak dapat terhubung ke layanan AI. Periksa koneksi internet Anda lalu coba lagi.',
        'NETWORK_ERROR'
      )
    }
  }

  return new AiServiceError(
    'Gagal memproses permintaan AI. Coba lagi beberapa saat.',
    'UNKNOWN'
  )
}

/**
 * Service tunggal untuk seluruh pemanggilan AI lintas modul melalui Supabase Edge Function `ai-gateway`.
 * API key LLM tidak pernah disimpan atau diakses di frontend.
 */
export const aiService = {
  async invoke<TResponse, TPayload extends Record<string, unknown> = Record<string, unknown>>(
    familyId: string,
    action: string,
    payload: TPayload = {} as TPayload
  ): Promise<AiGatewayResult<TResponse>> {
    if (isBrowserOffline()) {
      throw new AiServiceError(
        'Fitur AI memerlukan koneksi internet. Anda tetap bisa memakai fitur manual saat offline.',
        'OFFLINE'
      )
    }

    if (!isSupabaseConfigured) {
      throw new AiServiceError(
        'Supabase belum dikonfigurasi. Fitur AI belum dapat digunakan.',
        'NOT_CONFIGURED'
      )
    }

    const supabase = getSupabase()
    const { data, error } = await supabase.functions.invoke<GatewaySuccessPayload<TResponse>>(
      'ai-gateway',
      {
        body: { familyId, action, payload }
      }
    )

    if (error) {
      throw await mapAiError(error)
    }

    if (data?.error) {
      throw new AiServiceError(
        data.error.message || 'Gagal memproses permintaan AI.',
        toKnownCode(data.error.code)
      )
    }

    if (!data || data.data === undefined || !data.meta) {
      throw new AiServiceError('Respons layanan AI tidak lengkap.', 'AI_PROVIDER_ERROR')
    }

    return {
      data: data.data,
      meta: data.meta
    }
  },

  async checkHealth(familyId: string): Promise<AiGatewayResult<AiHealthData>> {
    return this.invoke<AiHealthData>(familyId, 'system.health')
  }
}
