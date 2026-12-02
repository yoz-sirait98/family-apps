<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, useTemplateRef, watch } from 'vue'
import { LoaderCircle, X } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import type { SaveShoppingListInput, ShoppingList } from '@/modules/shopping/types/shopping'

const props = withDefaults(
  defineProps<{
    open: boolean
    initial?: ShoppingList | null
    saving?: boolean
  }>(),
  {
    initial: null,
    saving: false
  }
)

const emit = defineEmits<{
  close: []
  submit: [payload: SaveShoppingListInput]
}>()

const titleId = useId()
const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')
const titleInputRef = useTemplateRef<HTMLInputElement>('titleInput')

const form = reactive({
  title: '',
  storeName: '',
  plannedFor: '',
  notes: ''
})

const validationError = ref<string | null>(null)
const isEditing = computed(() => Boolean(props.initial))

let triggerElement: HTMLElement | null = null

function hydrateForm(): void {
  validationError.value = null
  if (props.initial) {
    form.title = props.initial.title
    form.storeName = props.initial.storeName ?? ''
    form.plannedFor = props.initial.plannedFor ?? ''
    form.notes = props.initial.notes ?? ''
  } else {
    form.title = ''
    form.storeName = ''
    form.plannedFor = ''
    form.notes = ''
  }
}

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

  if (typeof el.showModal === 'function') {
    if (!el.open) el.showModal()
  } else {
    el.setAttribute('open', '')
  }

  void nextTick(() => {
    titleInputRef.value?.focus()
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
  () => [props.open, props.initial?.id] as const,
  ([isOpen]) => {
    if (isOpen) {
      hydrateForm()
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

if (props.open) {
  hydrateForm()
}

onBeforeUnmount(() => {
  if (props.open) {
    closeDialog()
  }
})

function requestClose(): void {
  if (!props.saving) {
    emit('close')
  }
}

function onNativeCancel(event: Event): void {
  event.preventDefault()
  requestClose()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    requestClose()
  }
}

function onDialogClick(event: MouseEvent): void {
  if (event.target === dialogRef.value) {
    requestClose()
  }
}

function handleSubmit(): void {
  const cleanTitle = form.title.trim()
  if (!cleanTitle) {
    validationError.value = 'Nama daftar belanja wajib diisi.'
    return
  }

  validationError.value = null
  emit('submit', {
    title: cleanTitle,
    storeName: form.storeName.trim() || null,
    plannedFor: form.plannedFor || null,
    notes: form.notes.trim() || null
  })
}
</script>

<template>
  <dialog
    ref="dialog"
    class="shopping-dialog"
    :aria-labelledby="titleId"
    :aria-busy="saving ? 'true' : undefined"
    @cancel="onNativeCancel"
    @keydown="onKeydown"
    @click="onDialogClick"
  >
    <div class="shopping-dialog__panel">
      <header class="shopping-dialog__header">
        <h2 :id="titleId" class="shopping-dialog__title">
          {{ isEditing ? 'Ubah Daftar Belanja' : 'Buat Daftar Belanja Baru' }}
        </h2>
        <button
          type="button"
          class="shopping-dialog__close"
          aria-label="Tutup formulir daftar belanja"
          :disabled="saving"
          @click="requestClose"
        >
          <X :size="20" aria-hidden="true" />
        </button>
      </header>

      <form class="shopping-dialog__body" @submit.prevent="handleSubmit">
        <p v-if="validationError" class="shopping-dialog__error" role="alert">
          {{ validationError }}
        </p>

        <FormField label="Nama daftar" required>
          <template #default="{ id, describedBy }">
            <input
              :id="id"
              ref="titleInput"
              v-model="form.title"
              type="text"
              class="field-input"
              placeholder="Contoh: Pasar Mingguan, Supermarket Bulanan, Apotek"
              maxlength="100"
              :aria-describedby="describedBy"
              :disabled="saving"
            />
          </template>
        </FormField>

        <div class="shopping-dialog__grid">
          <FormField label="Tempat atau toko" hint="Opsional, memudahkan pemisahan lokasi belanja.">
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                v-model="form.storeName"
                type="text"
                class="field-input"
                placeholder="Contoh: Pasar Segar, Superindo"
                maxlength="80"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
            </template>
          </FormField>

          <FormField label="Rencana tanggal" hint="Opsional.">
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                v-model="form.plannedFor"
                type="date"
                class="field-input"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
            </template>
          </FormField>
        </div>

        <FormField label="Catatan daftar" hint="Opsional, misalnya bawa tas kain atau kartu member.">
          <template #default="{ id, describedBy }">
            <textarea
              :id="id"
              v-model="form.notes"
              rows="2"
              class="field-input"
              placeholder="Tulis pengingat singkat untuk daftar ini..."
              maxlength="300"
              :aria-describedby="describedBy"
              :disabled="saving"
            />
          </template>
        </FormField>

        <footer class="shopping-dialog__footer">
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="saving"
            @click="requestClose"
          >
            Batal
          </button>
          <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
            <LoaderCircle v-if="saving" class="shopping-dialog__spin" :size="18" aria-hidden="true" />
            <span>{{ isEditing ? 'Simpan Perubahan' : 'Buat Daftar' }}</span>
          </button>
        </footer>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
/* Bayangan dalam dipakai karena dialog mengambang di atas halaman utama */
.shopping-dialog {
  width: min(32rem, calc(100vw - 2 * var(--space-4)));
  max-width: 100%;
  max-height: calc(100dvh - 2 * var(--space-4));
  margin: auto;
  padding: 0;
  color: var(--color-text);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.shopping-dialog::backdrop {
  background: rgb(32 42 53 / 48%);
}

.shopping-dialog__panel {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 2 * var(--space-4));
}

.shopping-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.shopping-dialog__title {
  font-size: var(--text-lg);
}

.shopping-dialog__close {
  display: inline-grid;
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
  border-radius: var(--radius-md);
}

.shopping-dialog__close:hover:not(:disabled) {
  color: var(--color-heading);
  background: var(--color-surface-muted);
}

.shopping-dialog__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  overflow-y: auto;
}

.shopping-dialog__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

.shopping-dialog__error {
  padding: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
}

.shopping-dialog__footer {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

.shopping-dialog__spin {
  animation: shopping-modal-spin 0.9s linear infinite;
}

@keyframes shopping-modal-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (min-width: 560px) {
  .shopping-dialog__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .shopping-dialog__footer {
    flex-direction: row;
    justify-content: flex-end;
  }
}
</style>
