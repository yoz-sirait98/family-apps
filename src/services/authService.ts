import type { AuthChangeEvent, Session, Subscription, User } from '@supabase/supabase-js'
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase'

interface AuthLikeError {
  code?: string
  status?: number
  name?: string
  message?: string
}

export interface SignInResult {
  session: Session
  user: User
}

export function mapAuthError(error: unknown): string {
  if (!isSupabaseConfigured) {
    return 'Layanan autentikasi belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY di .env.local, lalu jalankan ulang aplikasi.'
  }

  const candidate = error as AuthLikeError | null
  const code = typeof candidate?.code === 'string' ? candidate.code.toLowerCase() : ''
  const name = typeof candidate?.name === 'string' ? candidate.name : ''
  const status = typeof candidate?.status === 'number' ? candidate.status : undefined
  const message = typeof candidate?.message === 'string' ? candidate.message : ''

  if (/belum dikonfigurasi/i.test(message)) {
    return 'Layanan autentikasi belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY di .env.local, lalu jalankan ulang aplikasi.'
  }

  if (
    code === 'invalid_credentials' ||
    code === 'invalid_grant' ||
    /invalid login credentials|invalid email or password/i.test(message)
  ) {
    return 'Email atau kata sandi salah. Periksa kembali lalu coba lagi.'
  }

  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return 'Email akun belum terverifikasi di Supabase Authentication.'
  }

  if (
    code === 'over_request_rate_limit' ||
    code === 'too_many_requests' ||
    status === 429 ||
    /rate limit|too many requests|for security purposes/i.test(message)
  ) {
    return 'Terlalu banyak percobaan masuk. Tunggu beberapa saat sebelum mencoba lagi.'
  }

  if (
    name === 'AuthRetryableFetchError' ||
    status === 0 ||
    /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(message)
  ) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
  }

  if (code === 'user_banned' || /user is banned/i.test(message)) {
    return 'Akun ini sedang dinonaktifkan.'
  }

  if (typeof status === 'number' && status >= 500 && status < 600) {
    return 'Layanan autentikasi sedang sibuk. Coba lagi beberapa saat lagi.'
  }

  return 'Gagal memproses autentikasi. Coba lagi beberapa saat.'
}

export const authService = {
  isConfigured(): boolean {
    return isSupabaseConfigured
  },

  async getSession(): Promise<Session | null> {
    if (!isSupabaseConfigured) {
      return null
    }

    let response: Awaited<ReturnType<ReturnType<typeof getSupabase>['auth']['getSession']>>
    try {
      response = await getSupabase().auth.getSession()
    } catch (err) {
      throw new Error(mapAuthError(err))
    }

    if (response.error) {
      throw new Error(mapAuthError(response.error))
    }

    return response.data.session
  },

  onAuthStateChange(
    callback: (event: AuthChangeEvent, session: Session | null) => void
  ): Subscription | null {
    if (!isSupabaseConfigured) {
      return null
    }

    const { data } = getSupabase().auth.onAuthStateChange(callback)
    return data.subscription
  },

  async signInWithPassword(email: string, password: string): Promise<SignInResult> {
    const normalizedEmail = email.trim()
    if (!normalizedEmail || !password) {
      throw new Error('Email dan kata sandi wajib diisi.')
    }

    let response: Awaited<ReturnType<ReturnType<typeof getSupabase>['auth']['signInWithPassword']>>
    try {
      response = await getSupabase().auth.signInWithPassword({
        email: normalizedEmail,
        password
      })
    } catch (err) {
      throw new Error(mapAuthError(err))
    }

    if (response.error) {
      throw new Error(mapAuthError(response.error))
    }

    if (!response.data.session || !response.data.user) {
      throw new Error('Sesi masuk tidak tersedia. Silakan coba lagi.')
    }

    return {
      session: response.data.session,
      user: response.data.user
    }
  },

  async signOut(): Promise<void> {
    if (!isSupabaseConfigured) {
      return
    }

    let response: Awaited<ReturnType<ReturnType<typeof getSupabase>['auth']['signOut']>>
    try {
      response = await getSupabase().auth.signOut()
    } catch (err) {
      throw new Error(mapAuthError(err))
    }

    if (response.error) {
      throw new Error(mapAuthError(response.error))
    }
  }
}
