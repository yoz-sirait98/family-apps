<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppTopbar from '@/components/layout/AppTopbar.vue'
import AppBottomNav from '@/components/layout/AppBottomNav.vue'
import ToastHost from '@/components/common/ToastHost.vue'
import AuthLayout from '@/layouts/AuthLayout.vue'

const route = useRoute()
const isAuthLayout = computed(() => route.meta?.layout === 'auth')

// Router memakai hash, jadi fokus dipindahkan langsung ke elemen agar tidak mengganti route.
function skipToContent(): void {
  document.getElementById('main-content')?.focus()
}
</script>

<template>
  <a class="skip-link" href="#main-content" @click.prevent="skipToContent">Lewati ke konten utama</a>

  <AuthLayout v-if="isAuthLayout">
    <RouterView />
  </AuthLayout>

  <div v-else class="app-shell">
    <AppTopbar />
    <main id="main-content" class="app-container" tabindex="-1">
      <RouterView />
    </main>
    <AppBottomNav />
  </div>

  <ToastHost />
</template>
