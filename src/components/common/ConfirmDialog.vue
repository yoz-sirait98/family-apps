<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import { LoaderCircle, TriangleAlert } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    message: string
    confirmLabel?: string
    cancelLabel?: string
    danger?: boolean
    busy?: boolean
  }>(),
  {
    confirmLabel: 'Ya, lanjutkan',
    cancelLabel: 'Batal',
    danger: false,
    busy: false
  }
)

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const titleId = useId()
const descId = useId()
const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')
const cancelButtonRef = useTemplateRef<HTMLButtonElement>('cancelButton')

let triggerElement: HTMLElement | null = null

function restoreFocus(): void {
  if (triggerElement && triggerElement.isConnected) {
    triggerElement.focus()
  }
  triggerElement = null
}

function openDialog(): void {
  const el = dialogRef.value
  if (!el) return

  if (document.activeElement instanceof HTMLElement && !el.contains(document.activeElement)) {
    triggerElement = document.activeElement
  }

  // Fallback atribut open dipakai pada lingkungan uji seperti jsdom yang belum memiliki showModal.
  if (typeof el.showModal === 'function') {
    if (!el.open) el.showModal()
  } else {
    el.setAttribute('open', '')
  }

  void nextTick(() => {
    if (el && !el.contains(document.activeElement)) {
      cancelButtonRef.value?.focus()
    }
  })
}

function closeDialog(): void {
  const el = dialogRef.value
  if (el) {
    if (typeof el.close === 'function' && el.open) {
      el.close()
    } else {
      el.removeAttribute('open')
    }
  }
  restoreFocus()
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      openDialog()
    } else {
      closeDialog()
    }
  }
)

onMounted(() => {
  if (props.open) {
    openDialog()
  }
})

onBeforeUnmount(() => {
  if (props.open) {
    closeDialog()
  }
})

function onNativeCancel(event: Event): void {
  // Cegah penutupan bawaan browser agar visibilitas tetap dikendalikan penuh oleh prop open.
  event.preventDefault()
  if (!props.busy) {
    emit('cancel')
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    if (!props.busy) {
      emit('cancel')
    }
  }
}

function onDialogClick(event: MouseEvent): void {
  if (event.target === dialogRef.value && !props.busy) {
    emit('cancel')
  }
}

function onCancelClick(): void {
  if (!props.busy) {
    emit('cancel')
  }
}

function onConfirmClick(): void {
  if (!props.busy) {
    emit('confirm')
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    class="confirm-dialog"
    :aria-labelledby="titleId"
    :aria-describedby="descId"
    :aria-busy="busy ? 'true' : undefined"
    @cancel="onNativeCancel"
    @keydown="onKeydown"
    @click="onDialogClick"
  >
    <div class="confirm-dialog__panel">
      <div class="confirm-dialog__header">
        <span v-if="danger" class="confirm-dialog__badge" aria-hidden="true">
          <TriangleAlert :size="20" aria-hidden="true" />
        </span>
        <h2 :id="titleId" class="confirm-dialog__title">{{ title }}</h2>
      </div>

      <p :id="descId" class="confirm-dialog__message">{{ message }}</p>

      <div class="confirm-dialog__actions">
        <button
          ref="cancelButton"
          type="button"
          class="btn-app btn-app--ghost"
          :disabled="busy"
          @click="onCancelClick"
        >
          {{ cancelLabel }}
        </button>
        <button
          type="button"
          class="btn-app"
          :class="danger ? 'btn-app--danger' : 'btn-app--primary'"
          :disabled="busy"
          @click="onConfirmClick"
        >
          <LoaderCircle v-if="busy" class="confirm-dialog__spinner" :size="18" aria-hidden="true" />
          <span>{{ confirmLabel }}</span>
        </button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
/* Bayangan dalam dipakai karena modal memblokir halaman di belakangnya */
.confirm-dialog {
  width: min(26rem, calc(100vw - 2 * var(--space-4)));
  max-width: 100%;
  margin: auto;
  padding: 0;
  color: var(--color-text);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg, var(--shadow-md));
}

.confirm-dialog::backdrop {
  background: rgb(32 42 53 / 48%);
}

.confirm-dialog__panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-5);
}

.confirm-dialog__header {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.confirm-dialog__badge {
  display: inline-grid;
  flex: 0 0 2.5rem;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  color: var(--color-danger);
  background: var(--color-danger-soft);
  border-radius: var(--radius-pill);
}

.confirm-dialog__title {
  font-size: var(--text-lg);
  letter-spacing: -0.02em;
}

.confirm-dialog__message {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.confirm-dialog__actions {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.confirm-dialog__actions .btn-app {
  width: 100%;
}

.confirm-dialog__spinner {
  animation: confirm-spin 0.9s linear infinite;
}

@keyframes confirm-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (min-width: 480px) {
  .confirm-dialog__panel {
    padding: var(--space-6);
  }

  .confirm-dialog__actions {
    flex-direction: row;
    justify-content: flex-end;
  }

  .confirm-dialog__actions .btn-app {
    width: auto;
  }
}
</style>
