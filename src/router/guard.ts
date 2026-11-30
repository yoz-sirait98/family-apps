import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'

export interface GuardState {
  isAuthenticated: boolean
  hasFamily: boolean
}

type GuardTarget = Pick<RouteLocationNormalized, 'name' | 'fullPath' | 'meta' | 'query'>

/** Accepts only in-app paths so `?redirect=` cannot send the user to another origin. */
export function safeRedirect(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return null
  return value
}

/**
 * Pure navigation decision, kept separate from the router so it can be unit tested.
 * Setup is also the landing page when the household failed to load: it shows the error
 * with a retry instead of the create form, so an existing owner never creates a duplicate.
 */
export function resolveNavigation(to: GuardTarget, state: GuardState): true | RouteLocationRaw {
  const isPublic = to.meta.requiresAuth === false

  if (!state.isAuthenticated) {
    if (isPublic) return true
    const redirect = to.fullPath !== '/' ? to.fullPath : undefined
    return { name: 'login', query: redirect ? { redirect } : {} }
  }

  if (!state.hasFamily) {
    return to.name === 'setup' ? true : { name: 'setup', query: to.query }
  }

  if (to.name === 'login' || to.name === 'setup') {
    return safeRedirect(to.query.redirect) ?? { name: 'home' }
  }

  return true
}
