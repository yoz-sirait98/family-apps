import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { AuthChangeEvent, Session, Subscription, User } from '@supabase/supabase-js'

const mockIsConfigured = vi.fn(() => true)
const mockGetSession = vi.fn()
const mockOnAuthStateChange = vi.fn()
const mockSignInWithPassword = vi.fn()
const mockSignOut = vi.fn()

vi.mock('@/services/authService', () => ({
  authService: {
    isConfigured: () => mockIsConfigured(),
    getSession: () => mockGetSession(),
    onAuthStateChange: (cb: (event: AuthChangeEvent, session: Session | null) => void) =>
      mockOnAuthStateChange(cb),
    signInWithPassword: (email: string, password: string) =>
      mockSignInWithPassword(email, password),
    signOut: () => mockSignOut()
  }
}))

vi.mock('@/modules/household/repositories/householdRepository', () => ({
  householdRepository: {
    getMyFamily: vi.fn(),
    listMembers: vi.fn(),
    createFamily: vi.fn(),
    updateFamily: vi.fn(),
    createMember: vi.fn(),
    updateMember: vi.fn(),
    setMemberActive: vi.fn()
  }
}))

import { useAuthStore } from '../auth'
import { useHouseholdStore } from '@/modules/household/stores/household'

function createFakeSession(userId = 'user-1'): Session {
  const user = {
    id: userId,
    email: 'owner@contoh.com',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00Z'
  } as User

  return {
    access_token: 'access-1',
    refresh_token: 'refresh-1',
    expires_in: 3600,
    token_type: 'bearer',
    user
  } as Session
}

describe('useAuthStore', () => {
  let authChangeCallback: ((event: AuthChangeEvent, session: Session | null) => void) | null = null

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    authChangeCallback = null
    mockIsConfigured.mockReturnValue(true)
    mockOnAuthStateChange.mockImplementation(
      (cb: (event: AuthChangeEvent, session: Session | null) => void) => {
        authChangeCallback = cb
        return { unsubscribe: vi.fn() } as unknown as Subscription
      }
    )
  })

  it('menandai initialized = true tanpa melempar error saat Supabase belum dikonfigurasi', async () => {
    mockIsConfigured.mockReturnValue(false)
    const authStore = useAuthStore()

    await expect(authStore.init()).resolves.toBeUndefined()

    expect(authStore.initialized).toBe(true)
    expect(authStore.isAuthenticated).toBe(false)
    expect(mockGetSession).not.toHaveBeenCalled()
  })

  it('menjalankan init secara idempoten walau dipanggil bersamaan', async () => {
    const fakeSession = createFakeSession()
    mockGetSession.mockResolvedValue(fakeSession)

    const authStore = useAuthStore()
    await Promise.all([authStore.init(), authStore.init(), authStore.init()])

    expect(mockGetSession).toHaveBeenCalledTimes(1)
    expect(mockOnAuthStateChange).toHaveBeenCalledTimes(1)
    expect(authStore.initialized).toBe(true)
    expect(authStore.isAuthenticated).toBe(true)
    expect(authStore.user?.email).toBe('owner@contoh.com')
  })

  it('mereset householdStore saat menerima event SIGNED_OUT dari listener auth', async () => {
    const fakeSession = createFakeSession()
    mockGetSession.mockResolvedValue(fakeSession)

    const authStore = useAuthStore()
    const householdStore = useHouseholdStore()
    householdStore.family = {
      id: 'fam-1',
      ownerUserId: 'user-1',
      name: 'Keluarga Budi',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
    householdStore.loaded = true

    await authStore.init()
    expect(authChangeCallback).not.toBeNull()

    authChangeCallback!('SIGNED_OUT', null)

    expect(authStore.isAuthenticated).toBe(false)
    expect(householdStore.family).toBeNull()
    expect(householdStore.loaded).toBe(false)
  })

  it('memperbarui sesi pada signIn dan mereset householdStore pada signOut', async () => {
    const fakeSession = createFakeSession()
    mockSignInWithPassword.mockResolvedValue({ session: fakeSession, user: fakeSession.user })
    mockSignOut.mockResolvedValue(undefined)

    const authStore = useAuthStore()
    const householdStore = useHouseholdStore()

    await authStore.signIn('owner@contoh.com', 'rahasia123')
    expect(authStore.isAuthenticated).toBe(true)

    householdStore.family = {
      id: 'fam-1',
      ownerUserId: 'user-1',
      name: 'Keluarga Budi',
      timezone: 'Asia/Jakarta',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z'
    }
    householdStore.loaded = true

    await authStore.signOut()

    expect(mockSignOut).toHaveBeenCalledTimes(1)
    expect(authStore.session).toBeNull()
    expect(authStore.isAuthenticated).toBe(false)
    expect(householdStore.hasFamily).toBe(false)
    expect(householdStore.loaded).toBe(false)
  })
})
