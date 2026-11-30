<script setup lang="ts">
import { CircleAlert, CircleCheck, X } from 'lucide-vue-next'
import { useToast } from '@/composables/useToast'

const { toasts, dismiss } = useToast()
</script>

<template>
  <div class="toast-host" aria-label="Pemberitahuan">
    <TransitionGroup name="toast-item" tag="div" class="toast-stack">
      <div
        v-for="item in toasts"
        :key="item.id"
        class="toast-card"
        :class="`toast-card--${item.variant}`"
        :role="item.variant === 'error' ? 'alert' : 'status'"
      >
        <span class="toast-icon" aria-hidden="true">
          <CircleAlert v-if="item.variant === 'error'" :size="20" aria-hidden="true" />
          <CircleCheck v-else :size="20" aria-hidden="true" />
        </span>
        <p class="toast-message">{{ item.message }}</p>
        <button
          type="button"
          class="toast-close"
          aria-label="Tutup pemberitahuan"
          @click="dismiss(item.id)"
        >
          <X :size="18" aria-hidden="true" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-host {
  position: fixed;
  right: var(--space-4);
  bottom: calc(var(--nav-height) + env(safe-area-inset-bottom) + var(--space-3));
  left: var(--space-4);
  z-index: 50;
  pointer-events: none;
}

.toast-stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  max-width: 26rem;
  margin-inline: auto;
}

/* Bayangan tegas dipakai karena toast melayang di atas konten halaman */
.toast-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg, var(--shadow-md));
  pointer-events: auto;
}

.toast-card--success {
  background: var(--color-success-soft, var(--color-primary-soft));
  border-color: var(--color-success, var(--color-primary));
}

.toast-card--error {
  background: var(--color-danger-soft);
  border-color: var(--color-danger);
}

.toast-icon {
  display: inline-grid;
  flex: none;
  place-items: center;
}

.toast-card--success .toast-icon {
  color: var(--color-success, var(--color-primary-strong));
}

.toast-card--error .toast-icon {
  color: var(--color-danger);
}

.toast-message {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--text-sm);
  font-weight: 500;
  color: var(--color-text);
  overflow-wrap: anywhere;
}

.toast-close {
  display: inline-grid;
  flex: 0 0 var(--touch-target);
  place-items: center;
  min-width: var(--touch-target);
  min-height: var(--touch-target);
  padding: 0;
  color: var(--color-text);
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
}

.toast-close:hover {
  background: rgb(32 42 53 / 8%);
  border-color: var(--color-border-strong);
}

.toast-close:active {
  background: rgb(32 42 53 / 14%);
  transform: scale(0.96);
}

@media (min-width: 640px) {
  .toast-host {
    right: var(--gutter);
    left: auto;
    width: min(26rem, calc(100vw - 2 * var(--gutter)));
  }

  .toast-stack {
    margin-inline: 0;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .toast-item-enter-active,
  .toast-item-leave-active {
    transition: opacity var(--duration-fast) ease, transform var(--duration-fast) ease;
  }

  .toast-item-enter-from,
  .toast-item-leave-to {
    opacity: 0;
    transform: translateY(0.5rem);
  }
}
</style>
