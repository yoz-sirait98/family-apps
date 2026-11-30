import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

function normalizeBasePath(raw: string | undefined): string {
  const trimmed = raw?.trim() ?? ''
  if (!trimmed || trimmed === '/') return '/'
  const withLeading = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    // Set VITE_BASE_PATH=/repository-name/ for project GitHub Pages.
    // Use / for a custom domain or username.github.io root site.
    base: normalizeBasePath(env.VITE_BASE_PATH),
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    plugins: [
      vue(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
        manifest: {
          id: 'family-apps',
          name: 'Family Apps',
          short_name: 'Family',
          lang: 'id',
          description: 'Aplikasi pribadi untuk membantu keluarga mengelola resep, olahraga, dan kegiatan sehari-hari.',
          theme_color: '#f7f8fa',
          background_color: '#f7f8fa',
          display: 'standalone',
          start_url: './',
          scope: './',
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        },
        workbox: {
          // Only the app shell is precached. Family data is private and must never be cached.
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
          navigateFallback: 'index.html',
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/[^/]+\.supabase\.co\/.*/i,
              handler: 'NetworkOnly'
            }
          ]
        }
      })
    ]
  }
})
