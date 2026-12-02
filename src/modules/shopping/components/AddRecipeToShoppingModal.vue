<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { LoaderCircle, ShoppingBasket, X } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import type { PantryItem } from '@/modules/pantry/types/pantry'
import type { RecipeIngredient } from '@/modules/recipes/types/recipe'
import {
  buildRecipeShoppingDrafts,
  formatItemQuantityLabel
} from '@/modules/shopping/services/shoppingService'
import {
  SHOPPING_CATEGORIES,
  type RecipeShoppingDraftItem,
  type SaveShoppingItemInput,
  type ShoppingList
} from '@/modules/shopping/types/shopping'

const NEW_LIST_VALUE = '__new_list__'

const props = withDefaults(
  defineProps<{
    open: boolean
    recipeId: string
    recipeTitle: string
    scaleFactor: number
    ingredients: readonly RecipeIngredient[]
    availablePantryItems: readonly PantryItem[]
    activeLists: readonly ShoppingList[]
    saving?: boolean
  }>(),
  {
    saving: false
  }
)

const emit = defineEmits<{
  close: []
  submit: [
    payload: {
      targetListId: string | null
      newListTitle: string
      items: SaveShoppingItemInput[]
    }
  ]
}>()

const titleId = useId()
const descId = useId()
const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')
const closeButtonRef = useTemplateRef<HTMLButtonElement>('closeButton')

const drafts = ref<RecipeShoppingDraftItem[]>([])
const destinationValue = ref<string>(NEW_LIST_VALUE)
const newListTitle = ref('')
const validationError = ref<string | null>(null)

const selectedCount = computed(() => drafts.value.filter((item) => item.selected).length)
const inPantryCount = computed(
  () => drafts.value.filter((item) => item.inPantryLabel !== null).length
)

let triggerElement: HTMLElement | null = null

function hydrateModal(): void {
  validationError.value = null
  drafts.value = buildRecipeShoppingDrafts({
    recipeId: props.recipeId,
    ingredients: props.ingredients,
    scaleFactor: props.scaleFactor,
    availablePantryItems: props.availablePantryItems
  })

  const firstActive = props.activeLists[0]
  destinationValue.value = firstActive ? firstActive.id : NEW_LIST_VALUE
  newListTitle.value = `Belanja: ${props.recipeTitle.trim()}`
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
      hydrateModal()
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
  hydrateModal()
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

function selectMissingOnly(): void {
  for (const row of drafts.value) {
    row.selected = !row.isWater && row.inPantryLabel === null
  }
}

function selectAllNonWater(): void {
  for (const row of drafts.value) {
    row.selected = !row.isWater
  }
}

function handleSubmit(): void {
  const chosen = drafts.value.filter((item) => item.selected)
  if (chosen.length === 0) {
    validationError.value = 'Pilih minimal satu bahan untuk dimasukkan ke daftar belanja.'
    return
  }

  const isCreatingNew = destinationValue.value === NEW_LIST_VALUE
  const trimmedTitle = newListTitle.value.trim()
  if (isCreatingNew && !trimmedTitle) {
    validationError.value = 'Nama daftar belanja baru wajib diisi.'
    return
  }

  validationError.value = null
  const items: SaveShoppingItemInput[] = chosen.map((item) => ({
    name: item.name,
    category: item.category,
    quantity: item.quantity,
    unit: item.unit,
    sourceRecipeId: item.sourceRecipeId,
    notes: item.notes
  }))

  emit('submit', {
    targetListId: isCreatingNew ? null : destinationValue.value,
    newListTitle: trimmedTitle,
    items
  })
}
</script>

<template>
  <dialog
    ref="dialog"
    class="recipe-shop-dialog"
    :aria-labelledby="titleId"
    :aria-describedby="descId"
    :aria-busy="saving ? 'true' : undefined"
    @cancel="onNativeCancel"
    @keydown="onKeydown"
    @click="onDialogClick"
  >
    <div class="recipe-shop-dialog__panel">
      <header class="recipe-shop-dialog__header">
        <div class="recipe-shop-dialog__heading">
          <span class="recipe-shop-dialog__icon" aria-hidden="true">
            <ShoppingBasket :size="20" aria-hidden="true" />
          </span>
          <div>
            <h2 :id="titleId" class="recipe-shop-dialog__title">Masukkan Bahan ke Belanja</h2>
            <p :id="descId" class="recipe-shop-dialog__subtitle">
              Bahan yang sudah tersedia di Stok Kulkas otomatis dilewati, tetapi tetap bisa dipilih.
            </p>
          </div>
        </div>
        <button
          ref="closeButton"
          type="button"
          class="recipe-shop-dialog__close"
          aria-label="Tutup dialog belanja resep"
          :disabled="saving"
          @click="requestClose"
        >
          <X :size="20" aria-hidden="true" />
        </button>
      </header>

      <form class="recipe-shop-dialog__body" @submit.prevent="handleSubmit">
        <p v-if="validationError" class="recipe-shop-dialog__error" role="alert">
          {{ validationError }}
        </p>

        <div class="destination-box">
          <FormField label="Simpan ke daftar belanja">
            <template #default="{ id }">
              <select
                :id="id"
                v-model="destinationValue"
                class="field-input"
                :disabled="saving"
              >
                <option v-for="list in activeLists" :key="list.id" :value="list.id">
                  {{ list.title }}{{ list.storeName ? ` (${list.storeName})` : '' }}
                </option>
                <option :value="NEW_LIST_VALUE">+ Buat daftar belanja baru</option>
              </select>
            </template>
          </FormField>

          <FormField
            v-if="destinationValue === NEW_LIST_VALUE"
            label="Nama daftar belanja baru"
            required
          >
            <template #default="{ id }">
              <input
                :id="id"
                v-model="newListTitle"
                type="text"
                class="field-input"
                placeholder="Contoh: Belanja Sop Ayam"
                maxlength="100"
                :disabled="saving"
              />
            </template>
          </FormField>
        </div>

        <div class="selection-toolbar">
          <p class="selection-summary">
            <strong>{{ selectedCount }}</strong> bahan dipilih<template v-if="inPantryCount > 0">, {{ inPantryCount }} terdeteksi di kulkas</template>.
          </p>
          <div class="selection-actions">
            <button
              type="button"
              class="btn-app btn-app--ghost btn-app--sm"
              :disabled="saving"
              @click="selectMissingOnly"
            >
              Hanya yang kurang
            </button>
            <button
              type="button"
              class="btn-app btn-app--ghost btn-app--sm"
              :disabled="saving"
              @click="selectAllNonWater"
            >
              Pilih semua
            </button>
          </div>
        </div>

        <ul class="draft-list">
          <li
            v-for="row in drafts"
            :key="row.ingredientId"
            class="draft-row"
            :class="{ 'is-muted': !row.selected }"
          >
            <label class="draft-row__check">
              <input v-model="row.selected" type="checkbox" :disabled="saving" />
              <span class="draft-row__text">
                <strong>{{ row.name }}</strong>
                <span class="draft-row__meta">
                  <template v-if="formatItemQuantityLabel(row)">
                    {{ formatItemQuantityLabel(row) }}
                  </template>
                  <template v-if="row.notes"> · {{ row.notes }}</template>
                </span>
              </span>
            </label>

            <div class="draft-row__side">
              <span v-if="row.inPantryLabel" class="status-pill status-pill--success">
                {{ row.inPantryLabel }}
              </span>
              <span v-else-if="row.isWater" class="status-pill status-pill--muted">
                Air dapur
              </span>

              <label :for="`cat-${row.ingredientId}`" class="sr-only">
                Kategori untuk {{ row.name }}
              </label>
              <select
                v-if="row.selected"
                :id="`cat-${row.ingredientId}`"
                v-model="row.category"
                class="draft-row__cat"
                :disabled="saving"
              >
                <option v-for="cat in SHOPPING_CATEGORIES" :key="cat.value" :value="cat.value">
                  {{ cat.label }}
                </option>
              </select>
            </div>
          </li>
        </ul>

        <footer class="recipe-shop-dialog__footer">
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="saving"
            @click="requestClose"
          >
            Batal
          </button>
          <button
            type="submit"
            class="btn-app btn-app--primary"
            :disabled="saving || selectedCount === 0"
          >
            <LoaderCircle
              v-if="saving"
              class="recipe-shop-dialog__spin"
              :size="18"
              aria-hidden="true"
            />
            <span>Tambahkan {{ selectedCount }} bahan</span>
          </button>
        </footer>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
/* Bayangan dalam dipakai karena dialog mengambang di atas halaman detail resep */
.recipe-shop-dialog {
  width: min(38rem, calc(100vw - 2 * var(--space-4)));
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

.recipe-shop-dialog::backdrop {
  background: rgb(32 42 53 / 48%);
}

.recipe-shop-dialog__panel {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 2 * var(--space-4));
}

.recipe-shop-dialog__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.recipe-shop-dialog__heading {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
}

.recipe-shop-dialog__icon {
  display: inline-grid;
  flex: 0 0 2.5rem;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  color: var(--color-primary-strong);
  background: var(--tone-butter);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.recipe-shop-dialog__title {
  font-size: var(--text-lg);
}

.recipe-shop-dialog__subtitle {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.recipe-shop-dialog__close {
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

.recipe-shop-dialog__close:hover:not(:disabled) {
  color: var(--color-heading);
  background: var(--color-surface-muted);
}

.recipe-shop-dialog__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  overflow-y: auto;
}

.recipe-shop-dialog__error {
  padding: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
}

.destination-box {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.selection-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.selection-summary {
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.selection-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.draft-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.draft-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.draft-row.is-muted {
  background: var(--color-surface-muted);
}

.draft-row__check {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: var(--touch-target);
  flex: 1 1 12rem;
  min-width: 0;
}

.draft-row__check input[type='checkbox'] {
  width: 1.25rem;
  height: 1.25rem;
  flex: none;
  accent-color: var(--color-primary);
}

.draft-row__text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.draft-row__meta {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.draft-row__side {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.draft-row__cat {
  min-height: var(--touch-target);
  padding: var(--space-1) var(--space-2);
  font-family: var(--font-body);
  font-size: var(--text-xs);
  font-weight: 600;
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-sm);
}

.recipe-shop-dialog__footer {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

.recipe-shop-dialog__spin {
  animation: recipe-shop-spin 0.9s linear infinite;
}

@keyframes recipe-shop-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (min-width: 560px) {
  .recipe-shop-dialog__footer {
    flex-direction: row;
    justify-content: flex-end;
  }
}
</style>
