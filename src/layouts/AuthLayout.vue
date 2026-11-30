<script setup lang="ts">
import { Users } from 'lucide-vue-next'
</script>

<template>
  <div class="auth-layout">
    <div class="auth-layout__inner">
      <header class="auth-layout__brand">
        <span class="auth-layout__mark" aria-hidden="true">
          <Users :size="22" :stroke-width="2.25" aria-hidden="true" />
        </span>
        <div class="auth-layout__brand-copy">
          <span class="auth-layout__name">Family<span class="auth-layout__name-accent">Apps</span></span>
          <span class="auth-layout__caption">Ruang privat keluarga</span>
        </div>
      </header>

      <main id="main-content" class="auth-layout__main" tabindex="-1">
        <slot />
      </main>
    </div>
  </div>
</template>

<style scoped>
.auth-layout {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 100vh;
  min-height: 100dvh;
  padding: var(--space-6) var(--space-4) calc(var(--space-8) + env(safe-area-inset-bottom));
  background: var(--color-bg);
}

.auth-layout__inner {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  width: 100%;
  max-width: 26rem;
  margin-inline: auto;
}

.auth-layout__brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-3);
}

.auth-layout__mark {
  display: inline-grid;
  flex: 0 0 2.5rem;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-radius: var(--radius-md);
}

.auth-layout__brand-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.auth-layout__name {
  font: 800 var(--text-xl) / 1.1 var(--font-heading);
  letter-spacing: -0.03em;
  color: var(--color-heading);
}

.auth-layout__name-accent {
  font-weight: 700;
  color: var(--color-primary);
}

.auth-layout__caption {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.auth-layout__main {
  width: 100%;
  padding: var(--space-5);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

/* Hindari kartu ganda bila halaman di dalam slot sudah memakai .card-surface */
.auth-layout__main:has(> .card-surface) {
  padding: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
}

@media (min-width: 640px) {
  .auth-layout {
    padding: var(--space-10) var(--space-6);
  }

  .auth-layout__inner {
    max-width: 27rem;
    gap: var(--space-6);
  }

  .auth-layout__main {
    padding: var(--space-6);
  }

  .auth-layout__main:has(> .card-surface) {
    padding: 0;
  }
}

@media (min-width: 960px) {
  .auth-layout {
    padding: var(--space-12) var(--space-8);
  }

  .auth-layout__inner {
    max-width: 28rem;
  }
}
</style>
