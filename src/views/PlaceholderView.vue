<script setup lang="ts">
defineProps<{ title: string; description: string }>()
</script>
<template>
  <section class="placeholder">
    <p class="eyebrow">FAMILY HUB</p>
    <h1>{{ title }}</h1>
    <p>{{ description }}</p>
    <RouterLink to="/" class="back-link">← Back to home</RouterLink>
  </section>
</template>
