import { createRouter, createWebHashHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useHouseholdStore } from '@/modules/household/stores/household'
import { resolveNavigation } from './guard'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    layout?: 'app' | 'auth'
    title?: string
  }
}

export const router = createRouter({
  // Hash history avoids GitHub Pages SPA 404 rewrites.
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/modules/household/pages/LoginPage.vue'),
      meta: { requiresAuth: false, layout: 'auth', title: 'Masuk' }
    },
    {
      path: '/setup',
      name: 'setup',
      component: () => import('@/modules/household/pages/HouseholdSetupPage.vue'),
      meta: { layout: 'auth', title: 'Siapkan Keluarga' }
    },
    { path: '/', name: 'home', component: () => import('@/views/HomeView.vue'), meta: { title: 'Beranda' } },
    {
      path: '/recipes',
      name: 'recipes',
      component: () => import('@/views/PlaceholderView.vue'),
      meta: { title: 'Resep' }
    },
    {
      path: '/workout',
      name: 'workout',
      component: () => import('@/views/PlaceholderView.vue'),
      meta: { title: 'Workout' }
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('@/modules/household/pages/SettingsPage.vue'),
      meta: { title: 'Pengaturan' }
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { title: 'Halaman tidak ditemukan' }
    }
  ]
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.init()

  const household = useHouseholdStore()
  if (auth.isAuthenticated && !household.loaded && !household.loading) {
    await household.loadHousehold()
  }

  return resolveNavigation(to, { isAuthenticated: auth.isAuthenticated, hasFamily: household.hasFamily })
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · Family Apps` : 'Family Apps'
})
