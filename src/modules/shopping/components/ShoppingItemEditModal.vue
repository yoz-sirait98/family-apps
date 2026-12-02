<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useId, useTemplateRef, watch } from 'vue'
import { LoaderCircle, X } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import type { FamilyMember } from '@/modules/household/types/household'
import {
  parseOptionalQuantityInput,
  parseOptionalRupiahInput
} from '@/modules/shopping/services/shoppingService'
import {
  SHOPPING_CATEGORIES,
  type SaveShoppingItemInput,
  type ShoppingCategory,
  type ShoppingItem
} from '@/modules/shopping/types/shopping'

const COMMON_SHOPPING_UNITS = [
  'kg',
  'gram',
  'liter',
  'ml',
  'buah',
  'butir',
  'ikat',
  'bungkus',
  'pak',
  'botol',
  'kaleng',
  'kotak',
  'papan',
  'potong'
] as const

const props = withDefaults(
  defineProps<{
    open: boolean
    item: ShoppingItem | null
    members: FamilyMember[]
    saving?: boolean
  }>(),
  {
    saving: false
  }
)

const emit = defineEmits<{
  close: []
  submit: [payload: SaveShoppingItemInput]
}>()

const titleId = useId()
const unitListId = useId()
const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')
const nameInputRef = useTemplateRef<HTMLInputElement>('nameInput')

const form = reactive<{
  name: string
  category: ShoppingCategory
  quantity: string
  unit: string
  estimatedPrice: string
  assignedMemberId: string
  notes: string
}>({
  name: '',
  category: 'lainnya',
  quantity: '',
  unit: '',
  estimatedPrice: '',
  assignedMemberId: '',
  notes: ''
})

const validationError = ref<string | null>(null)
const activeMembers = computed(() => props.members.filter((m) => m.isActive))

let triggerElement: HTMLElement | null = null

function hydrateForm(): void {
  validationError.value = null
  if (props.item) {
    form.name = props.item.name
    form.category = props.item.category
    form.quantity = props.item.quantity !== null ? String(props.item.quantity) : ''
    form.unit = props.item.unit ?? ''
    form.estimatedPrice =
      props.item.estimatedPrice !== null ? String(props.item.estimatedPrice) : ''
    form.assignedMemberId = props.item.assignedMemberId ?? ''
    form.notes = props.item.notes ?? ''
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
    nameInputRef.value?.focus()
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
  () => [props.open, props.item?.id] as const,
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
  const cleanName = form.name.trim()
  if (!cleanName) {
    validationError.value = 'Nama barang wajib diisi.'
    return
  }

  try {
    const qty = parseOptionalQuantityInput(form.quantity)
    const price = parseOptionalRupiahInput(form.estimatedPrice)

    validationError.value = null
    emit('submit', {
      name: cleanName,
      category: form.category,
      quantity: qty,
      unit: form.unit.trim() || null,
      estimatedPrice: price,
      assignedMemberId: form.assignedMemberId || null,
      sourceRecipeId: props.item?.sourceRecipeId ?? null,
      notes: form.notes.trim() || null
    })
  } catch (err) {
    validationError.value =
      err instanceof Error ? err.message : 'Periksa kembali jumlah atau perkiraan harga.'
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    class="item-dialog"
    :aria-labelledby="titleId"
    :aria-busy="saving ? 'true' : undefined"
    @cancel="onNativeCancel"
    @keydown="onKeydown"
    @click="onDialogClick"
  >
    <div class="item-dialog__panel">
      <header class="item-dialog__header">
        <h2 :id="titleId" class="item-dialog__title">Ubah Rincian Barang</h2>
        <button
          type="button"
          class="item-dialog__close"
          aria-label="Tutup formulir barang"
          :disabled="saving"
          @click="requestClose"
        >
          <X :size="20" aria-hidden="true" />
        </button>
      </header>

      <form class="item-dialog__body" @submit.prevent="handleSubmit">
        <p v-if="validationError" class="item-dialog__error" role="alert">
          {{ validationError }}
        </p>

        <FormField label="Nama barang" required>
          <template #default="{ id, describedBy }">
            <input
              :id="id"
              ref="nameInput"
              v-model="form.name"
              type="text"
              class="field-input"
              placeholder="Contoh: Telur ayam negeri"
              maxlength="120"
              :aria-describedby="describedBy"
              :disabled="saving"
            />
          </template>
        </FormField>

        <div class="item-dialog__grid">
          <FormField label="Kategori lorong">
            <template #default="{ id }">
              <select :id="id" v-model="form.category" class="field-input" :disabled="saving">
                <option v-for="cat in SHOPPING_CATEGORIES" :key="cat.value" :value="cat.value">
                  {{ cat.label }}
                </option>
              </select>
            </template>
          </FormField>

          <FormField
            label="Perkiraan harga baris ini (Rp)"
            hint="Opsional, total harga untuk barang ini."
          >
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                v-model="form.estimatedPrice"
                type="text"
                inputmode="numeric"
                class="field-input"
                placeholder="Contoh: 28000"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
            </template>
          </FormField>
        </div>

        <div class="item-dialog__grid">
          <FormField label="Jumlah" hint="Opsional.">
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                v-model="form.quantity"
                type="text"
                inputmode="decimal"
                class="field-input"
                placeholder="Contoh: 1,5"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
            </template>
          </FormField>

          <FormField label="Satuan" hint="Opsional.">
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                v-model="form.unit"
                type="text"
                :list="unitListId"
                class="field-input"
                placeholder="Contoh: kg, ikat, bungkus"
                maxlength="32"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
              <datalist :id="unitListId">
                <option v-for="u in COMMON_SHOPPING_UNITS" :key="u" :value="u" />
              </datalist>
            </template>
          </FormField>
        </div>

        <FormField v-if="activeMembers.length > 0" label="Titip ke anggota keluarga" hint="Opsional.">
          <template #default="{ id, describedBy }">
            <select
              :id="id"
              v-model="form.assignedMemberId"
              class="field-input"
              :aria-describedby="describedBy"
              :disabled="saving"
            >
              <option value="">Siapa saja</option>
              <option v-for="member in activeMembers" :key="member.id" :value="member.id">
                {{ member.displayName }}
              </option>
            </select>
          </template>
        </FormField>

        <FormField label="Catatan barang" hint="Opsional.">
          <template #default="{ id, describedBy }">
            <input
              :id="id"
              v-model="form.notes"
              type="text"
              class="field-input"
              placeholder="Contoh: pilih ukuran sedang, merek bebas"
              maxlength="180"
              :aria-describedby="describedBy"
              :disabled="saving"
            />
          </template>
        </FormField>

        <footer class="item-dialog__footer">
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="saving"
            @click="requestClose"
          >
            Batal
          </button>
          <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
            <LoaderCircle v-if="saving" class="item-dialog__spin" :size="18" aria-hidden="true" />
            <span>Simpan Barang</span>
          </button>
        </footer>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
/* Bayangan dalam dipakai karena dialog mengambang di atas daftar belanja */
.item-dialog {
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

.item-dialog::backdrop {
  background: rgb(32 42 53 / 48%);
}

.item-dialog__panel {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 2 * var(--space-4));
}

.item-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.item-dialog__title {
  font-size: var(--text-lg);
}

.item-dialog__close {
  display: inline-grid;
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
  border-radius: var(--radius-md);
}

.item-dialog__close:hover:not(:disabled) {
  color: var(--color-heading);
  background: var(--color-surface-muted);
}

.item-dialog__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  overflow-y: auto;
}

.item-dialog__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

.item-dialog__error {
  padding: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
}

.item-dialog__footer {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

.item-dialog__spin {
  animation: item-modal-spin 0.9s linear infinite;
}

@keyframes item-modal-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (min-width: 560px) {
  .item-dialog__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .item-dialog__footer {
    flex-direction: row;
    justify-content: flex-end;
  }
}
</style>
