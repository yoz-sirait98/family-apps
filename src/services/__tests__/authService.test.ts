import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Session, User } from '@supabase/supabase-js'

const mockGetSession = vi.fn()
const mockOnAuthStateChange = vi.fn()
const mockSignInWithPassword = vi.fn()
const mockSignOut = vi.fn()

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
      auth: {
        getSession: mockGetSession,
        onAuthStateChange: mockOnAuthStateChange,
        signInWithPassword: mockSignInWithPassword,
        signOut: mockSignOut
      }
    }
  }
}))

import { authService, mapAuthError } from '../authService'

function makeFakeSession(): { session: Session; user: User } {
  const user = {
    id: 'user-1',
    email: 'owner@contoh.com',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00Z'
  } as User

  const session = {
    access_token: 'token-abc',
    refresh_token: 'refresh-abc',
    expires_in: 3600,
    token_type: 'bearer',
    user
  } as Session

  return { session, user }
}

describe('authService', () => {
  beforeEach(() => {
    mockConfigured = true
    vi.clearAllMocks()
  })

  describe('mapAuthError', () => {
    it('memetakan kredensial salah ke pesan bahasa Indonesia', () => {
      expect(
        mapAuthError({ message: 'Invalid login credentials', code: 'invalid_credentials' })
      ).toBe('Email atau kata sandi salah. Periksa kembali lalu coba lagi.')
    })

    it('memetakan gangguan jaringan ke pesan koneksi bahasa Indonesia', () => {
      expect(mapAuthError(new Error('Failed to fetch'))).toBe(
        'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
      )
      expect(mapAuthError({ name: 'AuthRetryableFetchError', message: 'NetworkError' })).toBe(
        'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
      )
    })

    it('memetakan rate limit ke pesan tunggu bahasa Indonesia', () => {
      expect(mapAuthError({ status: 429, message: 'Request rate limit reached' })).toBe(
        'Terlalu banyak percobaan masuk. Tunggu beberapa saat sebelum mencoba lagi.'
      )
    })

    it('memetakan konfigurasi env kosong ke pesan konfigurasi yang aman', () => {
      mockConfigured = false
      expect(mapAuthError(new Error('anything'))).toContain('VITE_SUPABASE_URL')
    })

    it('menyembunyikan detail internal tak dikenal di balik pesan umum', () => {
      const msg = mapAuthError(new Error('postgres internal secret_key=xyz123'))
      expect(msg).toBe('Gagal memproses autentikasi. Coba lagi beberapa saat.')
      expect(msg).not.toContain('secret_key')
    })
  })

  describe('signInWithPassword & signOut', () => {
    it('merapikan spasi email dan mengembalikan session saat signIn berhasil', async () => {
      const fake = makeFakeSession()
      mockSignInWithPassword.mockResolvedValue({ data: fake, error: null })

      const result = await authService.signInWithPassword('  owner@contoh.com  ', 'rahasia123')

      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: 'owner@contoh.com',
        password: 'rahasia123'
      })
      expect(result.user.email).toBe('owner@contoh.com')
      expect(result.session.access_token).toBe('token-abc')
    })

    it('melempar pesan Indonesia saat Supabase mengembalikan error kredensial', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { session: null, user: null },
        error: { message: 'Invalid login credentials', code: 'invalid_credentials' }
      })

      await expect(
        authService.signInWithPassword('owner@contoh.com', 'salah')
      ).rejects.toThrowError('Email atau kata sandi salah. Periksa kembali lalu coba lagi.')
    })

    it('menjalankan signOut saat dikonfigurasi dan aman saat belum dikonfigurasi', async () => {
      mockSignOut.mockResolvedValue({ error: null })
      await expect(authService.signOut()).resolves.toBeUndefined()
      expect(mockSignOut).toHaveBeenCalledTimes(1)

      mockConfigured = false
      await expect(authService.signOut()).resolves.toBeUndefined()
      expect(mockSignOut).toHaveBeenCalledTimes(1)
    })
  })
})
