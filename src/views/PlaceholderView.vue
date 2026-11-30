<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeft, Construction } from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
import { findModuleByRoute } from '@/config/modules'

// Judul dan deskripsi dari props router dipakai sebagai cadangan bila modul belum terdaftar di registry.
const props = defineProps<{ title?: string; description?: string }>()

const route = useRoute()
const registered = computed(() => findModuleByRoute(route.path))
const heading = computed(() => registered.value?.title ?? (route.path === '/settings' ? 'Pengaturan' : props.title) ?? '')
const summary = computed(() => (route.path === '/settings' ? 'Atur preferensi aplikasi.' : registered.value?.description ?? props.description))
const emptyTitle = computed(() => (route.path === '/settings' ? 'Belum ada pengaturan' : 'Segera hadir'))
const emptyMessage = computed(() =>
  route.path === '/settings'
    ? 'Pilihan pengaturan akan muncul di sini.'
    : 'Halaman ini sedang disiapkan.'
)
</script>

<template>
  <section class="placeholder">
    <h1>{{ heading }}</h1>
    <p v-if="summary" class="summary">{{ summary }}</p>

    <EmptyState :title="emptyTitle" :message="emptyMessage" :icon="Construction" class="placeholder-state">
      <RouterLink to="/" class="btn-app btn-app--ghost">
        <ArrowLeft :size="18" aria-hidden="true" />
        Kembali ke Beranda
      </RouterLink>
    </EmptyState>
  </section>
</template>

<style scoped>
.placeholder h1 {
  margin-bottom: var(--space-2);
  font-size: var(--text-2xl);
  font-weight: 800;
  letter-spacing: -0.03em;
}

.summary {
  color: var(--color-text-muted);
}

.placeholder-state {
  margin-top: var(--space-6);
}
</style>
