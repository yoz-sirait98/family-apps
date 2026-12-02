<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { LoaderCircle, Refrigerator, X } from 'lucide-vue-next'
import {
  PANTRY_LOCATIONS,
  type PantryLocation
} from '@/modules/pantry/types/pantry'
import {
  defaultPantryLocationForCategory,
  formatItemQuantityLabel,
  toPantryCategory
} from '@/modules/shopping/services/shoppingService'
import {
  SHOPPING_CATEGORY_LABELS,
  type RestockShoppingItemInput,
  type ShoppingItem
} from '@/modules/shopping/types/shopping'

interface RestockRowDraft {
  shoppingItemId: string
  name: string
  quantityLabel: string
  categoryLabel: string
  selected: boolean
  storageLocation: PantryLocation
  expiresAt: string
  pantryCategory: ReturnType<typeof toPantryCategory>
}

const props = withDefaults(
  defineProps<{
    open: boolean
    items: ShoppingItem[]
    saving?: boolean
  }>(),
  {
    saving: false
  }
)

const emit = defineEmits<{
  close: []
  submit: [entries: RestockShoppingItemInput[]]
}>()

const titleId = useId()
const descId = useId()
const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')
const closeButtonRef = useTemplateRef<HTMLButtonElement>('closeButton')

const rows = ref<RestockRowDraft[]>([])

const selectedCount = computed(() => rows.value.filter((row) => row.selected).length)

let triggerElement: HTMLElement | null = null

function hydrateRows(): void {
  rows.value = props.items.map((item) => ({
    shoppingItemId: item.id,
    name: item.name,
    quantityLabel: formatItemQuantityLabel(item),
    categoryLabel: SHOPPING_CATEGORY_LABELS[item.category],
    selected: true,
    storageLocation: defaultPantryLocationForCategory(item.category),
    expiresAt: '',
    pantryCategory: toPantryCategory(item.category)
  }))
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
    closeButtonRef.value?.focus()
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
      hydrateRows()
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
  hydrateRows()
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
  const selectedEntries: RestockShoppingItemInput[] = rows.value
    .filter((row) => row.selected)
    .map((row) => ({
      shoppingItemId: row.shoppingItemId,
      storageLocation: row.storageLocation,
      category: row.pantryCategory,
      expiresAt: row.expiresAt || null
    }))

  if (selectedEntries.length === 0) return
  emit('submit', selectedEntries)
}
</script>

<template>
  <dialog
    ref="dialog"
    class="restock-dialog"
    :aria-labelledby="titleId"
    :aria-describedby="descId"
    :aria-busy="saving ? 'true' : undefined"
    @cancel="onNativeCancel"
    @keydown="onKeydown"
    @click="onDialogClick"
  >
    <div class="restock-dialog__panel">
      <header class="restock-dialog__header">
        <div class="restock-dialog__heading">
          <span class="restock-dialog__icon" aria-hidden="true">
            <Refrigerator :size="20" aria-hidden="true" />
          </span>
          <div>
            <h2 :id="titleId" class="restock-dialog__title">Masukkan ke Stok Kulkas</h2>
            <p :id="descId" class="restock-dialog__subtitle">
              Pilih tempat simpan dan tanggal kadaluarsa bila ada di kemasan.
            </p>
          </div>
        </div>
        <button
          ref="closeButton"
          type="button"
          class="restock-dialog__close"
          aria-label="Tutup dialog stok kulkas"
          :disabled="saving"
          @click="requestClose"
        >
          <X :size="20" aria-hidden="true" />
        </button>
      </header>

      <form class="restock-dialog__body" @submit.prevent="handleSubmit">
        <ul class="restock-list">
          <li v-for="row in rows" :key="row.shoppingItemId" class="restock-row">
            <label class="restock-row__check">
              <input v-model="row.selected" type="checkbox" :disabled="saving" />
              <span class="restock-row__info">
                <strong>{{ row.name }}</strong>
                <span class="restock-row__meta">
                  {{ row.categoryLabel }}<template v-if="row.quantityLabel"> · {{ row.quantityLabel }}</template>
                </span>
              </span>
            </label>

            <div v-if="row.selected" class="restock-row__fields">
              <div class="restock-field">
                <label :for="`loc-${row.shoppingItemId}`">Tempat simpan</label>
                <select
                  :id="`loc-${row.shoppingItemId}`"
                  v-model="row.storageLocation"
                  class="field-input"
                  :disabled="saving"
                >
                  <option v-for="loc in PANTRY_LOCATIONS" :key="loc.value" :value="loc.value">
                    {{ loc.label }}
                  </option>
                </select>
              </div>

              <div class="restock-field">
                <label :for="`exp-${row.shoppingItemId}`">Kadaluarsa (opsional)</label>
                <input
                  :id="`exp-${row.shoppingItemId}`"
                  v-model="row.expiresAt"
                  type="date"
                  class="field-input"
                  :disabled="saving"
                />
              </div>
            </div>
          </li>
        </ul>

        <footer class="restock-dialog__footer">
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="saving"
            @click="requestClose"
          >
            Nanti saja
          </button>
          <button
            type="submit"
            class="btn-app btn-app--primary"
            :disabled="saving || selectedCount === 0"
          >
            <LoaderCircle v-if="saving" class="restock-dialog__spin" :size="18" aria-hidden="true" />
            <span>Simpan {{ selectedCount }} bahan ke Kulkas</span>
          </button>
        </footer>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
/* Bayangan dalam dipakai karena dialog mengambang di atas daftar belanja */
.restock-dialog {
  width: min(36rem, calc(100vw - 2 * var(--space-4)));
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

.restock-dialog::backdrop {
  background: rgb(32 42 53 / 48%);
}

.restock-dialog__panel {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 2 * var(--space-4));
}

.restock-dialog__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.restock-dialog__heading {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
}

.restock-dialog__icon {
  display: inline-grid;
  flex: 0 0 2.5rem;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border-radius: var(--radius-md);
}

.restock-dialog__title {
  font-size: var(--text-lg);
}

.restock-dialog__subtitle {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.restock-dialog__close {
  display: inline-grid;
  flex: 0 0 var(--touch-target);
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
  border-radius: var(--radius-md);
}

.restock-dialog__close:hover:not(:disabled) {
  color: var(--color-heading);
  background: var(--color-surface-muted);
}

.restock-dialog__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  overflow-y: auto;
}

.restock-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.restock-row {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.restock-row__check {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--touch-target);
}

.restock-row__check input[type='checkbox'] {
  width: 1.25rem;
  height: 1.25rem;
  flex: none;
  accent-color: var(--color-primary);
}

.restock-row__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.restock-row__meta {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.restock-row__fields {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.restock-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.restock-field label {
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-heading);
}

.restock-dialog__footer {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

.restock-dialog__spin {
  animation: restock-spin 0.9s linear infinite;
}

@keyframes restock-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (min-width: 560px) {
  .restock-row__fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .restock-dialog__footer {
    flex-direction: row;
    justify-content: flex-end;
  }
}
</style>
