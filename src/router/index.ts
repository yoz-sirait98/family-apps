import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import PlaceholderView from '@/views/PlaceholderView.vue'

export const router = createRouter({
  // Hash history avoids GitHub Pages SPA 404 rewrites.
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', component: HomeView },
    { path: '/recipes', component: PlaceholderView, props: { title: 'Recipes', description: 'Your family recipe collection.' } },
    { path: '/workout', component: PlaceholderView, props: { title: 'Workout', description: 'Plans, schedules and progress.' } },
    { path: '/settings', component: PlaceholderView, props: { title: 'Settings', description: 'Application preferences.' } }
  ]
})
