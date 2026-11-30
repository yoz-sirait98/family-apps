<script setup lang="ts">
import { useRoute } from 'vue-router'
import { navItems } from '@/config/modules'

const route = useRoute()

function isActive(to: string): boolean {
  if (to === '/') return route.path === '/'
  return route.path === to || route.path.startsWith(`${to}/`)
}
</script>

<template>
  <nav class="bottom-nav" aria-label="Navigasi utama">
    <ul class="nav-list">
      <li v-for="item in navItems" :key="item.key" class="nav-cell">
        <RouterLink
          :to="item.route"
          class="nav-item"
          :class="{ 'is-active': isActive(item.route) }"
          :aria-current="isActive(item.route) ? 'page' : undefined"
        >
          <span class="nav-icon">
            <component :is="item.icon" :size="22" :stroke-width="isActive(item.route) ? 2.5 : 2" aria-hidden="true" />
          </span>
          <span class="nav-label">{{ item.label }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
/* Bayangan ke atas memisahkan bilah navigasi tetap dari konten yang digulir di bawahnya */
.bottom-nav {
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: 10;
  padding: var(--space-2) var(--space-2) calc(var(--space-2) + env(safe-area-inset-bottom));
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);
  box-shadow: var(--shadow-nav);
}

.nav-list {
  display: flex;
  justify-content: center;
  gap: var(--space-1);
  max-width: 32rem;
  margin: 0 auto;
  padding: 0;
  list-style: none;
}

.nav-cell {
  flex: 1 1 0;
  min-width: 0;
}

.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-height: 3.5rem;
  padding: var(--space-1);
  font-size: var(--text-xs);
  font-weight: 500;
  color: var(--color-text-muted);
  border-radius: var(--radius-md);
}

.nav-icon {
  display: grid;
  place-items: center;
  width: 3.25rem;
  height: 1.75rem;
  border-radius: var(--radius-pill);
  transition: background-color var(--duration-fast), transform var(--duration-fast);
}

.nav-label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-item:hover {
  color: var(--color-heading);
}

.nav-item:hover .nav-icon {
  background: var(--color-primary-soft);
}

.nav-item:active .nav-icon {
  background: var(--color-primary-soft);
  transform: scale(0.94);
}

.nav-item.is-active {
  font-weight: 700;
  color: var(--color-primary-strong);
}

/* Penanda aktif memakai bentuk pil, ikon lebih tebal, dan teks tebal, bukan hanya warna */
.nav-item.is-active .nav-icon {
  background: var(--color-primary-soft);
}
</style>
