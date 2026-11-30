<script setup lang="ts">
import { ArrowLeft, MapPinOff } from 'lucide-vue-next'
import EmptyState from '@/components/common/EmptyState.vue'
</script>

<template>
  <section>
    <h1 class="sr-only">Halaman tidak ditemukan</h1>
    <EmptyState
      title="Halaman tidak ditemukan"
      message="Alamat ini tidak ada di Family Apps. Mungkin tautannya sudah berubah."
      :icon="MapPinOff"
    >
      <RouterLink to="/" class="btn-app btn-app--ghost">
        <ArrowLeft :size="18" aria-hidden="true" />
        Kembali ke Beranda
      </RouterLink>
    </EmptyState>
  </section>
</template>
