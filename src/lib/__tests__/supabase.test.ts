import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('lib/supabase', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('melempar error berbahasa Indonesia jika env belum diisi', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
    const mod = await import('../supabase')

    expect(mod.isSupabaseConfigured).toBe(false)
    expect(mod.supabase).toBeNull()
    expect(() => mod.getSupabase()).toThrowError(/belum dikonfigurasi/)
  })

  it('mengembalikan client jika env sudah diisi', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
    const mod = await import('../supabase')

    expect(mod.isSupabaseConfigured).toBe(true)
    expect(mod.getSupabase()).toBe(mod.supabase)
  })
})
