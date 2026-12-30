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
      component: () => import('@/modules/recipes/pages/RecipesDashboardPage.vue'),
      meta: { title: 'Resep' }
    },
    {
      path: '/recipes/new',
      name: 'recipe-create',
      component: () => import('@/modules/recipes/pages/RecipeEditorPage.vue'),
      meta: { title: 'Tambah Resep' }
    },
    {
      path: '/recipes/pantry',
      name: 'recipes-pantry',
      component: () => import('@/modules/pantry/pages/PantryPage.vue'),
      meta: { title: 'Kulkas & Stok' }
    },
    {
      path: '/recipes/ai',
      name: 'recipes-ai',
      component: () => import('@/modules/recipes/pages/RecipeAiPage.vue'),
      meta: { title: 'AI Masak' }
    },
    {
      path: '/recipes/:id',
      name: 'recipe-detail',
      component: () => import('@/modules/recipes/pages/RecipeDetailPage.vue'),
      meta: { title: 'Detail Resep' }
    },
    {
      path: '/recipes/:id/edit',
      name: 'recipe-edit',
      component: () => import('@/modules/recipes/pages/RecipeEditorPage.vue'),
      meta: { title: 'Ubah Resep' }
    },
    {
      path: '/workout',
      name: 'workout',
      component: () => import('@/modules/workouts/pages/WorkoutDashboardPage.vue'),
      meta: { title: 'Workout' }
    },
    {
      path: '/workout/exercises',
      name: 'workout-exercises',
      component: () => import('@/modules/workouts/pages/ExerciseLibraryPage.vue'),
      meta: { title: 'Pustaka Gerakan' }
    },
    {
      path: '/workout/ai',
      name: 'workout-ai',
      component: () => import('@/modules/workouts/pages/WorkoutAiPage.vue'),
      meta: { title: 'AI Workout Coach' }
    },
    {
      path: '/workout/plans/new',
      name: 'workout-plan-create',
      component: () => import('@/modules/workouts/pages/WorkoutPlanEditorPage.vue'),
      meta: { title: 'Buat Program Latihan' }
    },
    {
      path: '/workout/plans/:id',
      name: 'workout-plan-detail',
      component: () => import('@/modules/workouts/pages/WorkoutPlanDetailPage.vue'),
      meta: { title: 'Detail Program Latihan' }
    },
    {
      path: '/workout/plans/:id/edit',
      name: 'workout-plan-edit',
      component: () => import('@/modules/workouts/pages/WorkoutPlanEditorPage.vue'),
      meta: { title: 'Ubah Program Latihan' }
    },
    {
      path: '/cycle',
      name: 'cycle',
      component: () => import('@/modules/cycle/pages/CycleDashboardPage.vue'),
      meta: { title: 'Siklus Haid' }
    },
    {
      path: '/cycle/calendar',
      name: 'cycle-calendar',
      component: () => import('@/modules/cycle/pages/CycleCalendarPage.vue'),
      meta: { title: 'Kalender Siklus' }
    },
    {
      path: '/cycle/history',
      name: 'cycle-history',
      component: () => import('@/modules/cycle/pages/CycleHistoryPage.vue'),
      meta: { title: 'Riwayat Siklus' }
    },
    {
      path: '/cycle/settings',
      name: 'cycle-settings',
      component: () => import('@/modules/cycle/pages/CycleSettingsPage.vue'),
      meta: { title: 'Pengaturan Siklus' }
    },
    {
      path: '/health',
      name: 'health',
      component: () => import('@/modules/health/pages/HealthDashboardPage.vue'),
      meta: { title: 'Kesehatan Keluarga' }
    },
    {
      path: '/health/vaccinations',
      name: 'health-vaccinations',
      component: () => import('@/modules/health/pages/HealthVaccinationsPage.vue'),
      meta: { title: 'Imunisasi' }
    },
    {
      path: '/health/medications',
      name: 'health-medications',
      component: () => import('@/modules/health/pages/HealthMedicationsPage.vue'),
      meta: { title: 'Obat' }
    },
    {
      path: '/health/measurements',
      name: 'health-measurements',
      component: () => import('@/modules/health/pages/HealthMeasurementsPage.vue'),
      meta: { title: 'Pengukuran' }
    },
    {
      path: '/health/visits',
      name: 'health-visits',
      component: () => import('@/modules/health/pages/HealthVisitsPage.vue'),
      meta: { title: 'Kunjungan' }
    },
    {
      path: '/shopping',
      name: 'shopping',
      component: () => import('@/modules/shopping/pages/ShoppingListsPage.vue'),
      meta: { title: 'Daftar Belanja' }
    },
    {
      path: '/shopping/:id',
      name: 'shopping-detail',
      component: () => import('@/modules/shopping/pages/ShoppingListDetailPage.vue'),
      meta: { title: 'Detail Daftar Belanja' }
    },
    {
      path: '/krl',
      name: 'krl',
      component: () => import('@/modules/krl/pages/KrlDashboardPage.vue'),
      meta: { title: 'Kereta KRL' }
    },
    {
      path: '/krl/line/:routeId',
      name: 'krl-line',
      component: () => import('@/modules/krl/pages/KrlLinePage.vue'),
      meta: { title: 'Rute KRL' }
    },
    {
      path: '/krl/trip/:tripId',
      name: 'krl-trip',
      component: () => import('@/modules/krl/pages/KrlTripPage.vue'),
      meta: { title: 'Rangkaian KRL' }
    },
    {
      path: '/makeup',
      name: 'makeup',
      component: () => import('@/modules/makeup/pages/MakeupPage.vue'),
      meta: { title: 'Koleksi Makeup' }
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
