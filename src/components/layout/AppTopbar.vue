<script setup lang="ts">
import { Users } from 'lucide-vue-next'
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <RouterLink class="brand" to="/" aria-label="Family Apps, ke Beranda">
        <span class="brand-mark" aria-hidden="true"><Users :size="20" :stroke-width="2.25" aria-hidden="true" /></span>
        <span class="brand-name">Family<span class="brand-light">Apps</span></span>
      </RouterLink>
      <span class="topbar-caption">Urusan keluarga, satu tempat</span>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

.topbar-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  min-height: var(--topbar-height);
  max-width: var(--container-max);
  margin-inline: auto;
  padding: 0 var(--gutter);
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--touch-target);
  padding-inline: var(--space-1);
  font: 800 var(--text-lg) / 1 var(--font-heading);
  letter-spacing: -0.03em;
  color: var(--color-heading);
  border-radius: var(--radius-sm);
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-radius: var(--radius-md);
  transition: background-color var(--duration-fast), transform var(--duration-fast);
}

.brand:hover .brand-mark {
  background: var(--color-primary-strong);
}

.brand:hover .brand-name {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.brand:active .brand-mark {
  background: var(--color-primary-active);
  transform: scale(0.95);
}

.brand-light {
  font-weight: 700;
  color: var(--color-primary);
}

.topbar-caption {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

@media (max-width: 479px) {
  .topbar-caption {
    display: none;
  }
}
</style>
