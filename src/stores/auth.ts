import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { Session, Subscription, User } from '@supabase/supabase-js'
import { authService } from '@/services/authService'
import { useHouseholdStore } from '@/modules/household/stores/household'

export const useAuthStore = defineStore('auth', () => {
  const session = ref<Session | null>(null)
  const initialized = ref(false)
  const loading = ref(false)

  let initPromise: Promise<void> | null = null
  let authSubscription: Subscription | null = null

  const user = computed<User | null>(() => session.value?.user ?? null)
  const isAuthenticated = computed(() => Boolean(session.value?.user))
  const isConfigured = computed(() => authService.isConfigured())

  async function init(): Promise<void> {
    if (initialized.value) {
      return
    }
    if (initPromise) {
      return initPromise
    }

    initPromise = (async () => {
      if (!authService.isConfigured()) {
        session.value = null
        initialized.value = true
        return
      }

      loading.value = true
      try {
        if (!authSubscription) {
          authSubscription = authService.onAuthStateChange((event, nextSession) => {
            const previousUserId = session.value?.user?.id ?? null
            const nextUserId = nextSession?.user?.id ?? null
            session.value = nextSession

            if (
              event === 'SIGNED_OUT' ||
              !nextSession ||
              (previousUserId && previousUserId !== nextUserId)
            ) {
              const householdStore = useHouseholdStore()
              householdStore.reset()
            }
          })
        }

        try {
          session.value = await authService.getSession()
        } catch {
          session.value = null
        }
      } finally {
        loading.value = false
        initialized.value = true
      }
    })()

    return initPromise
  }

  async function signIn(email: string, password: string): Promise<void> {
    loading.value = true
    try {
      const result = await authService.signInWithPassword(email, password)
      session.value = result.session
    } finally {
      loading.value = false
    }
  }

  async function signOut(): Promise<void> {
    loading.value = true
    const householdStore = useHouseholdStore()
    try {
      await authService.signOut()
    } finally {
      session.value = null
      householdStore.reset()
      loading.value = false
    }
  }

  return {
    session,
    user,
    initialized,
    loading,
    isAuthenticated,
    isConfigured,
    init,
    signIn,
    signOut
  }
})
