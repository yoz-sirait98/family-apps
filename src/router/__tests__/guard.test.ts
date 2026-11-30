import { describe, expect, it } from 'vitest'
import { resolveNavigation, safeRedirect } from '@/router/guard'

function route(name: string, fullPath: string, meta: Record<string, unknown> = {}, query = {}) {
  return { name, fullPath, meta, query }
}

const loggedOut = { isAuthenticated: false, hasFamily: false }
const noFamily = { isAuthenticated: true, hasFamily: false }
const ready = { isAuthenticated: true, hasFamily: true }

describe('resolveNavigation', () => {
  it('sends guests to login and remembers the target', () => {
    expect(resolveNavigation(route('settings', '/settings'), loggedOut)).toEqual({
      name: 'login',
      query: { redirect: '/settings' }
    })
    expect(resolveNavigation(route('home', '/'), loggedOut)).toEqual({ name: 'login', query: {} })
  })

  it('lets guests open public routes', () => {
    expect(resolveNavigation(route('login', '/login', { requiresAuth: false }), loggedOut)).toBe(true)
  })

  it('sends signed-in users without a household to setup', () => {
    expect(resolveNavigation(route('home', '/'), noFamily)).toEqual({ name: 'setup', query: {} })
    expect(resolveNavigation(route('setup', '/setup'), noFamily)).toBe(true)
  })

  it('moves ready users away from login and setup, honouring a safe redirect', () => {
    expect(resolveNavigation(route('login', '/login', { requiresAuth: false }), ready)).toEqual({ name: 'home' })
    expect(
      resolveNavigation(route('login', '/login', { requiresAuth: false }, { redirect: '/settings' }), ready)
    ).toBe('/settings')
    expect(resolveNavigation(route('settings', '/settings'), ready)).toBe(true)
  })
})

describe('safeRedirect', () => {
  it('rejects external and malformed targets', () => {
    expect(safeRedirect('//evil.example')).toBeNull()
    expect(safeRedirect('https://evil.example')).toBeNull()
    expect(safeRedirect('/\\evil.example')).toBeNull()
    expect(safeRedirect(['/settings'])).toBeNull()
    expect(safeRedirect('/settings')).toBe('/settings')
  })
})
