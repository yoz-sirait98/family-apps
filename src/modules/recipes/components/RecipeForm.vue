<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, CircleAlert, ClipboardPaste, Plus, Trash2 } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import RecipeCoverField from '@/modules/recipes/components/RecipeCoverField.vue'
import {
  CUSTOM_UNIT_SELECT_VALUE,
  RECIPE_UNIT_GROUPS,
  isApproximateUnit,
  isPresetRecipeUnit,
  normalizeKnownUnit,
  parseBulkIngredientsText,
  parseBulkStepsText
} from '@/modules/recipes/services/recipeKitchenService'
import { hasRecipeValidationErrors, validateRecipeInput } from '@/modules/recipes/services/recipeService'
import {
  RECIPE_DIFFICULTIES,
  type RecipeCategory,
  type RecipeDetail,
  type RecipeDifficulty,
  type RecipeValidationErrors,
  type SaveRecipeInput,
  type SaveRecipeWithMediaInput
} from '@/modules/recipes/types/recipe'

interface EditableIngredientRow {
  localKey: number
  ingredientName: string
  quantityText: string | number
  unitSelect: string
  customUnit: string
  notes: string
}

interface EditableStepRow {
  localKey: number
  instruction: string
  imagePath: string | null
}

const props = withDefaults(
  defineProps<{
    initialRecipe?: RecipeDetail | null
    categories: RecipeCategory[]
    existingCoverUrl: string | null
    busy?: boolean
    submitLabel?: string
  }>(),
  {
    initialRecipe: null,
    busy: false,
    submitLabel: 'Simpan resep'
  }
)

const emit = defineEmits<{
  submit: [payload: SaveRecipeWithMediaInput]
  cancel: []
  createCategory: [name: string, done: (createdId: string | null) => void]
}>()

const formRef = ref<HTMLFormElement | null>(null)

let nextRowKey = 1
function createRowKey(): number {
  const key = nextRowKey
  nextRowKey += 1
  return key
}

function createEditableIngredientRow(init?: {
  ingredientName?: string
  quantityText?: string | number
  unit?: string | null
  notes?: string | null
}): EditableIngredientRow {
  const rawUnit = init?.unit?.trim() ?? ''
  const normalizedUnit = normalizeKnownUnit(rawUnit)
  const usePreset = !rawUnit || isPresetRecipeUnit(normalizedUnit)

  return {
    localKey: createRowKey(),
    ingredientName: init?.ingredientName ?? '',
    quantityText: init?.quantityText ?? '',
    unitSelect: !rawUnit ? '' : usePreset ? normalizedUnit : CUSTOM_UNIT_SELECT_VALUE,
    customUnit: !rawUnit || usePreset ? '' : rawUnit,
    notes: init?.notes ?? ''
  }
}

function resolveRowUnit(row: EditableIngredientRow): string {
  if (row.unitSelect === CUSTOM_UNIT_SELECT_VALUE) {
    return row.customUnit.trim()
  }
  return row.unitSelect
}

function isIngredientRowBlank(row: EditableIngredientRow): boolean {
  const qtyEmpty =
    row.quantityText === '' || row.quantityText === null || row.quantityText === undefined
  return (
    !row.ingredientName.trim() &&
    qtyEmpty &&
    !resolveRowUnit(row) &&
    !row.notes.trim()
  )
}

const form = reactive({
  title: '',
  categoryId: '',
  description: '',
  sourceName: '',
  servingsText: '' as string | number,
  preparationMinutesText: '' as string | number,
  cookingMinutesText: '' as string | number,
  difficulty: 'easy' as RecipeDifficulty,
  isFavorite: false,
  notes: ''
})

const ingredients = ref<EditableIngredientRow[]>([])
const steps = ref<EditableStepRow[]>([])

const selectedCoverFile = ref<File | null>(null)
const removeCover = ref(false)

const showQuickCategory = ref(false)
const quickCategoryName = ref('')
const quickCategoryBusy = ref(false)
const quickCategoryError = ref<string | undefined>()

const showBulkIngredients = ref(false)
const bulkIngredientsText = ref('')
const bulkIngredientsError = ref<string | undefined>()

const showBulkSteps = ref(false)
const bulkStepsText = ref('')
const bulkStepsError = ref<string | undefined>()

const errors = ref<RecipeValidationErrors>({
  ingredientRows: {},
  stepRows: {}
})

const hasValidationSummary = computed(() => hasRecipeValidationErrors(errors.value))

function populateFromInitial(recipe: RecipeDetail | null): void {
  form.title = recipe?.title ?? ''
  form.categoryId = recipe?.categoryId ?? ''
  form.description = recipe?.description ?? ''
  form.sourceName = recipe?.sourceName ?? ''
  form.servingsText =
    recipe?.servings !== null && recipe?.servings !== undefined ? String(recipe.servings) : ''
  form.preparationMinutesText =
    recipe?.preparationMinutes !== null && recipe?.preparationMinutes !== undefined
      ? String(recipe.preparationMinutes)
      : ''
  form.cookingMinutesText =
    recipe?.cookingMinutes !== null && recipe?.cookingMinutes !== undefined
      ? String(recipe.cookingMinutes)
      : ''
  form.difficulty = recipe?.difficulty ?? 'easy'
  form.isFavorite = recipe?.isFavorite ?? false
  form.notes = recipe?.notes ?? ''

  selectedCoverFile.value = null
  removeCover.value = false
  showBulkIngredients.value = false
  bulkIngredientsText.value = ''
  bulkIngredientsError.value = undefined
  showBulkSteps.value = false
  bulkStepsText.value = ''
  bulkStepsError.value = undefined

  if (recipe && recipe.ingredients.length > 0) {
    ingredients.value = recipe.ingredients.map((item) =>
      createEditableIngredientRow({
        ingredientName: item.ingredientName,
        quantityText: item.quantity !== null ? String(item.quantity) : '',
        unit: item.unit,
        notes: item.notes
      })
    )
  } else {
    ingredients.value = [createEditableIngredientRow()]
  }

  if (recipe && recipe.steps.length > 0) {
    steps.value = recipe.steps.map((step) => ({
      localKey: createRowKey(),
      instruction: step.instruction,
      imagePath: step.imagePath
    }))
  } else {
    steps.value = [{ localKey: createRowKey(), instruction: '', imagePath: null }]
  }

  errors.value = { ingredientRows: {}, stepRows: {} }
}

watch(
  () => props.initialRecipe,
  (recipe) => {
    populateFromInitial(recipe ?? null)
  },
  { immediate: true }
)

function parseOptionalDecimal(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : Number.NaN
  }
  const trimmed = String(raw).trim().replace(',', '.')
  if (!trimmed) return null
  const num = Number(trimmed)
  return Number.isFinite(num) ? num : Number.NaN
}

function parseOptionalInt(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && Number.isInteger(raw) ? raw : Number.NaN
  }
  const trimmed = String(raw).trim()
  if (!trimmed) return null
  if (!/^-?\d+$/.test(trimmed)) return Number.NaN
  return Number.parseInt(trimmed, 10)
}

async function focusIngredientNameAt(index: number): Promise<void> {
  await nextTick()
  const inputs = formRef.value?.querySelectorAll<HTMLInputElement>(
    '[data-ingredient-name-input="true"]'
  )
  inputs?.[index]?.focus()
}

async function focusStepTextareaAt(index: number): Promise<void> {
  await nextTick()
  const areas = formRef.value?.querySelectorAll<HTMLTextAreaElement>(
    '[data-step-instruction-input="true"]'
  )
  areas?.[index]?.focus()
}

function addIngredientRow(): void {
  const nextIndex = ingredients.value.length
  ingredients.value = [...ingredients.value, createEditableIngredientRow()]
  void focusIngredientNameAt(nextIndex)
}

function handleIngredientEnterKey(index: number): void {
  if (props.busy) return
  if (index < ingredients.value.length - 1) {
    void focusIngredientNameAt(index + 1)
    return
  }
  addIngredientRow()
}

function removeIngredientRow(index: number): void {
  if (ingredients.value.length <= 1) return
  ingredients.value = ingredients.value.filter((_, idx) => idx !== index)
}

function moveIngredientRow(index: number, direction: -1 | 1): void {
  const targetIndex = index + direction
  if (targetIndex < 0 || targetIndex >= ingredients.value.length) return
  const copy = [...ingredients.value]
  const current = copy[index]
  const target = copy[targetIndex]
  if (!current || !target) return
  copy[index] = target
  copy[targetIndex] = current
  ingredients.value = copy
}

function applyBulkIngredients(): void {
  const parsed = parseBulkIngredientsText(bulkIngredientsText.value)
  if (parsed.length === 0) {
    bulkIngredientsError.value = 'Masukkan minimal satu baris bahan untuk ditambahkan.'
    return
  }

  const newRows = parsed.map((item) =>
    createEditableIngredientRow({
      ingredientName: item.ingredientName,
      quantityText: item.quantityText,
      unit: item.unit,
      notes: item.notes
    })
  )

  const existingNonBlank = ingredients.value.filter((row) => !isIngredientRowBlank(row))
  ingredients.value = [...existingNonBlank, ...newRows]
  bulkIngredientsText.value = ''
  bulkIngredientsError.value = undefined
  showBulkIngredients.value = false
}

function addStepRow(): void {
  const nextIndex = steps.value.length
  steps.value = [...steps.value, { localKey: createRowKey(), instruction: '', imagePath: null }]
  void focusStepTextareaAt(nextIndex)
}

function removeStepRow(index: number): void {
  if (steps.value.length <= 1) return
  steps.value = steps.value.filter((_, idx) => idx !== index)
}

function moveStepRow(index: number, direction: -1 | 1): void {
  const targetIndex = index + direction
  if (targetIndex < 0 || targetIndex >= steps.value.length) return
  const copy = [...steps.value]
  const current = copy[index]
  const target = copy[targetIndex]
  if (!current || !target) return
  copy[index] = target
  copy[targetIndex] = current
  steps.value = copy
}

function applyBulkSteps(): void {
  const parsed = parseBulkStepsText(bulkStepsText.value)
  if (parsed.length === 0) {
    bulkStepsError.value = 'Masukkan minimal satu baris langkah memasak.'
    return
  }

  const newSteps: EditableStepRow[] = parsed.map((instruction) => ({
    localKey: createRowKey(),
    instruction,
    imagePath: null
  }))

  const existingNonBlank = steps.value.filter((step) => step.instruction.trim().length > 0)
  steps.value = [...existingNonBlank, ...newSteps]
  bulkStepsText.value = ''
  bulkStepsError.value = undefined
  showBulkSteps.value = false
}

function onSelectCover(file: File): void {
  selectedCoverFile.value = file
  removeCover.value = false
}

function onClearCoverSelection(): void {
  selectedCoverFile.value = null
}

function onMarkRemoveCover(): void {
  selectedCoverFile.value = null
  removeCover.value = true
}

function onUndoRemoveCover(): void {
  removeCover.value = false
}

function submitQuickCategory(): void {
  const trimmed = quickCategoryName.value.trim()
  if (!trimmed) {
    quickCategoryError.value = 'Nama kategori wajib diisi.'
    return
  }

  quickCategoryError.value = undefined
  quickCategoryBusy.value = true
  emit('createCategory', trimmed, (createdId) => {
    quickCategoryBusy.value = false
    if (createdId) {
      form.categoryId = createdId
      quickCategoryName.value = ''
      showQuickCategory.value = false
    }
  })
}

function buildPayload(): SaveRecipeInput {
  return {
    recipeId: props.initialRecipe?.id?.trim() || null,
    categoryId: form.categoryId || null,
    title: form.title,
    description: form.description,
    sourceName: form.sourceName,
    servings: parseOptionalDecimal(form.servingsText),
    preparationMinutes: parseOptionalInt(form.preparationMinutesText),
    cookingMinutes: parseOptionalInt(form.cookingMinutesText),
    difficulty: form.difficulty,
    coverImagePath: props.initialRecipe?.coverImagePath ?? null,
    isFavorite: form.isFavorite,
    notes: form.notes,
    ingredients: ingredients.value.map((row) => ({
      ingredientName: row.ingredientName,
      quantity: parseOptionalDecimal(row.quantityText),
      unit: resolveRowUnit(row),
      notes: row.notes
    })),
    steps: steps.value.map((step) => ({
      instruction: step.instruction,
      imagePath: step.imagePath
    }))
  }
}

async function focusFirstInvalidControl(): Promise<void> {
  await nextTick()
  const firstInvalid = formRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
  firstInvalid?.focus()
}

function handleSubmit(): void {
  const baseInput = buildPayload()
  const validation = validateRecipeInput(baseInput)
  errors.value = validation

  if (hasRecipeValidationErrors(validation)) {
    void focusFirstInvalidControl()
    return
  }

  emit('submit', {
    ...baseInput,
    newCoverFile: selectedCoverFile.value,
    removeCover: removeCover.value,
    existingCoverPath: props.initialRecipe?.coverImagePath ?? null
  })
}
</script>

<template>
  <form ref="formRef" class="recipe-form" novalidate @submit.prevent="handleSubmit">
    <section class="card-surface recipe-form__section" aria-labelledby="section-info-heading">
      <h2 id="section-info-heading">Informasi resep</h2>

      <FormField v-slot="{ id, describedBy, invalid }" label="Nama resep" :error="errors.title" required>
        <input
          :id="id"
          v-model="form.title"
          type="text"
          class="field-input"
          maxlength="140"
          placeholder="Contoh: Soto Ayam Kampung Kuah Bening"
          :aria-describedby="describedBy"
          :aria-invalid="invalid || undefined"
          :disabled="busy"
        />
      </FormField>

      <div class="recipe-form__two-col">
        <div class="recipe-form__category-block">
          <FormField v-slot="{ id }" label="Kategori">
            <select :id="id" v-model="form.categoryId" class="field-input" :disabled="busy">
              <option value="">Tanpa kategori</option>
              <option v-for="category in categories" :key="category.id" :value="category.id">
                {{ category.name }}
              </option>
            </select>
          </FormField>
          <button
            v-if="!showQuickCategory"
            type="button"
            class="btn-app btn-app--soft btn-app--sm recipe-form__quick-cat-toggle"
            :disabled="busy"
            @click="showQuickCategory = true"
          >
            <Plus :size="16" aria-hidden="true" />
            <span>Buat kategori baru</span>
          </button>

          <div v-else class="recipe-form__quick-cat-box">
            <FormField
              v-slot="{ id, describedBy, invalid }"
              label="Nama kategori baru"
              :error="quickCategoryError"
            >
              <input
                :id="id"
                v-model="quickCategoryName"
                type="text"
                class="field-input"
                maxlength="60"
                placeholder="Contoh: Lauk Harian"
                :aria-describedby="describedBy"
                :aria-invalid="invalid || undefined"
                :disabled="quickCategoryBusy || busy"
                @keydown.enter.prevent="submitQuickCategory"
              />
            </FormField>
            <div class="recipe-form__quick-cat-actions">
              <button
                type="button"
                class="btn-app btn-app--primary"
                :disabled="quickCategoryBusy || busy"
                @click="submitQuickCategory"
              >
                {{ quickCategoryBusy ? 'Menyimpan' : 'Tambah kategori' }}
              </button>
              <button
                type="button"
                class="btn-app btn-app--ghost"
                :disabled="quickCategoryBusy || busy"
                @click="showQuickCategory = false"
              >
                Batal
              </button>
            </div>
          </div>
        </div>

        <FormField v-slot="{ id }" label="Asal resep (opsional)" hint="Misalnya Resep Ibu, Buku Masakan, atau kreasi sendiri.">
          <input
            :id="id"
            v-model="form.sourceName"
            type="text"
            class="field-input"
            maxlength="100"
            placeholder="Contoh: Resep Ibu"
            :disabled="busy"
          />
        </FormField>
      </div>

      <FormField v-slot="{ id }" label="Deskripsi singkat (opsional)">
        <textarea
          :id="id"
          v-model="form.description"
          class="field-input recipe-form__short-textarea"
          rows="3"
          maxlength="500"
          placeholder="Ceritakan singkat karakter rasa atau kapan masakan ini biasa disajikan."
          :disabled="busy"
        />
      </FormField>

      <label class="recipe-form__checkbox">
        <input v-model="form.isFavorite" type="checkbox" :disabled="busy" />
        <span>Tandai sebagai resep favorit keluarga</span>
      </label>
    </section>

    <section class="card-surface recipe-form__section" aria-labelledby="section-meta-heading">
      <h2 id="section-meta-heading">Waktu, porsi, dan tingkat kesulitan</h2>

      <div class="recipe-form__four-col">
        <FormField
          v-slot="{ id, describedBy, invalid }"
          label="Persiapan (menit)"
          :error="errors.preparationMinutes"
        >
          <input
            :id="id"
            v-model="form.preparationMinutesText"
            type="number"
            inputmode="numeric"
            min="0"
            step="1"
            class="field-input"
            placeholder="15"
            :aria-describedby="describedBy"
            :aria-invalid="invalid || undefined"
            :disabled="busy"
          />
        </FormField>

        <FormField
          v-slot="{ id, describedBy, invalid }"
          label="Memasak (menit)"
          :error="errors.cookingMinutes"
        >
          <input
            :id="id"
            v-model="form.cookingMinutesText"
            type="number"
            inputmode="numeric"
            min="0"
            step="1"
            class="field-input"
            placeholder="30"
            :aria-describedby="describedBy"
            :aria-invalid="invalid || undefined"
            :disabled="busy"
          />
        </FormField>

        <FormField v-slot="{ id, describedBy, invalid }" label="Porsi" :error="errors.servings">
          <input
            :id="id"
            v-model="form.servingsText"
            type="number"
            inputmode="decimal"
            min="0.5"
            step="0.5"
            class="field-input"
            placeholder="4"
            :aria-describedby="describedBy"
            :aria-invalid="invalid || undefined"
            :disabled="busy"
          />
        </FormField>

        <FormField v-slot="{ id }" label="Tingkat kesulitan">
          <select :id="id" v-model="form.difficulty" class="field-input" :disabled="busy">
            <option v-for="diff in RECIPE_DIFFICULTIES" :key="diff.value" :value="diff.value">
              {{ diff.label }}
            </option>
          </select>
        </FormField>
      </div>

      <RecipeCoverField
        :existing-cover-url="existingCoverUrl"
        :existing-cover-path="initialRecipe?.coverImagePath ?? null"
        :selected-file="selectedCoverFile"
        :remove-cover="removeCover"
        :disabled="busy"
        @select="onSelectCover"
        @clear-selection="onClearCoverSelection"
        @mark-remove="onMarkRemoveCover"
        @undo-remove="onUndoRemoveCover"
      />
    </section>

    <section class="card-surface recipe-form__section" aria-labelledby="section-ingredients-heading">
      <div class="recipe-form__section-head">
        <div>
          <h2 id="section-ingredients-heading">Bahan-bahan ({{ ingredients.length }})</h2>
          <p class="recipe-form__section-sub">
            Susun bahan sesuai urutan persiapan memasak. Tekan Enter pada kolom bahan untuk lanjut ke baris berikutnya.
          </p>
        </div>

        <button
          type="button"
          class="btn-app btn-app--ghost"
          :aria-expanded="showBulkIngredients"
          :disabled="busy"
          @click="showBulkIngredients = !showBulkIngredients"
        >
          <!-- Ikon papan klip menandakan aksi menempel daftar bahan dari catatan luar -->
          <ClipboardPaste :size="18" aria-hidden="true" />
          <span>{{ showBulkIngredients ? 'Tutup tempel cepat' : 'Tempel daftar bahan' }}</span>
        </button>
      </div>

      <div v-if="showBulkIngredients" class="recipe-form__bulk-box">
        <FormField
          v-slot="{ id, describedBy, invalid }"
          label="Tempel daftar bahan (satu bahan per baris)"
          hint="Takaran, satuan umum (seperti gr, sdm, siung, secukupnya), dan catatan otomatis dipisahkan ke tiap kolom."
          :error="bulkIngredientsError"
        >
          <textarea
            :id="id"
            v-model="bulkIngredientsText"
            class="field-input"
            rows="5"
            placeholder="500 gr daging ayam kampung, potong 8&#10;4 siung bawang putih (cincang halus)&#10;1,5 sdm kecap manis&#10;Garam secukupnya"
            :aria-describedby="describedBy"
            :aria-invalid="invalid || undefined"
            :disabled="busy"
          />
        </FormField>

        <div class="recipe-form__quick-cat-actions">
          <button
            type="button"
            class="btn-app btn-app--primary"
            :disabled="busy"
            @click="applyBulkIngredients"
          >
            Masukkan ke daftar bahan
          </button>
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="busy"
            @click="showBulkIngredients = false"
          >
            Batal
          </button>
        </div>
      </div>

      <p v-if="errors.ingredients" class="recipe-form__banner-error" role="alert">
        <CircleAlert :size="16" aria-hidden="true" />
        <span>{{ errors.ingredients }}</span>
      </p>

      <ol class="recipe-form__ordered-list">
        <li
          v-for="(row, index) in ingredients"
          :key="row.localKey"
          class="recipe-form__item-card"
        >
          <div class="recipe-form__item-head">
            <span class="recipe-form__item-number">Bahan {{ index + 1 }}</span>
            <div class="recipe-form__item-controls">
              <button
                type="button"
                class="btn-app btn-app--ghost recipe-form__icon-btn"
                :disabled="busy || index === 0"
                :aria-label="`Geser bahan ${index + 1} ke atas`"
                @click="moveIngredientRow(index, -1)"
              >
                <ArrowUp :size="16" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="btn-app btn-app--ghost recipe-form__icon-btn"
                :disabled="busy || index === ingredients.length - 1"
                :aria-label="`Geser bahan ${index + 1} ke bawah`"
                @click="moveIngredientRow(index, 1)"
              >
                <ArrowDown :size="16" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="btn-app btn-app--ghost recipe-form__icon-btn recipe-form__delete-btn"
                :disabled="busy || ingredients.length <= 1"
                :aria-label="`Hapus bahan ${index + 1}`"
                @click="removeIngredientRow(index)"
              >
                <Trash2 :size="16" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="recipe-form__ingredient-grid">
            <div class="recipe-form__ingredient-name">
              <FormField
                v-slot="{ id, describedBy, invalid }"
                :label="`Nama bahan ${index + 1}`"
                :error="errors.ingredientRows[index]"
                required
              >
                <input
                  :id="id"
                  v-model="row.ingredientName"
                  data-ingredient-name-input="true"
                  type="text"
                  class="field-input"
                  maxlength="120"
                  placeholder="Contoh: Daging ayam kampung"
                  :aria-describedby="describedBy"
                  :aria-invalid="invalid || undefined"
                  :disabled="busy"
                  @keydown.enter.prevent="handleIngredientEnterKey(index)"
                />
              </FormField>
            </div>

            <FormField v-slot="{ id }" :label="`Takaran ${index + 1}`">
              <input
                :id="id"
                v-model="row.quantityText"
                type="number"
                inputmode="decimal"
                min="0"
                step="any"
                class="field-input"
                :placeholder="isApproximateUnit(resolveRowUnit(row)) ? 'Opsional' : '500'"
                :disabled="busy"
                @keydown.enter.prevent="handleIngredientEnterKey(index)"
              />
            </FormField>

            <FormField v-slot="{ id }" :label="`Satuan ${index + 1}`">
              <select :id="id" v-model="row.unitSelect" class="field-input" :disabled="busy">
                <option value="">Tanpa satuan</option>
                <optgroup v-for="group in RECIPE_UNIT_GROUPS" :key="group.label" :label="group.label">
                  <option v-for="opt in group.options" :key="opt.value" :value="opt.value">
                    {{ opt.label }}
                  </option>
                </optgroup>
                <option :value="CUSTOM_UNIT_SELECT_VALUE">Satuan lain (ketik sendiri)</option>
              </select>
            </FormField>

            <div
              v-if="row.unitSelect === CUSTOM_UNIT_SELECT_VALUE"
              class="recipe-form__custom-unit"
            >
              <FormField v-slot="{ id }" :label="`Satuan khusus bahan ${index + 1}`">
                <input
                  :id="id"
                  v-model="row.customUnit"
                  type="text"
                  class="field-input"
                  maxlength="40"
                  placeholder="Contoh: loyang atau mangkuk"
                  :disabled="busy"
                  @keydown.enter.prevent="handleIngredientEnterKey(index)"
                />
              </FormField>
            </div>

            <div class="recipe-form__ingredient-notes">
              <FormField v-slot="{ id }" :label="`Catatan bahan ${index + 1} (opsional)`">
                <input
                  :id="id"
                  v-model="row.notes"
                  type="text"
                  class="field-input"
                  maxlength="120"
                  placeholder="Contoh: potong 8 bagian atau cincang halus"
                  :disabled="busy"
                  @keydown.enter.prevent="handleIngredientEnterKey(index)"
                />
              </FormField>
            </div>
          </div>
        </li>
      </ol>

      <div>
        <button type="button" class="btn-app btn-app--ghost" :disabled="busy" @click="addIngredientRow">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah bahan</span>
        </button>
      </div>
    </section>

    <section class="card-surface recipe-form__section" aria-labelledby="section-steps-heading">
      <div class="recipe-form__section-head">
        <div>
          <h2 id="section-steps-heading">Langkah memasak ({{ steps.length }})</h2>
          <p class="recipe-form__section-sub">Tulis tahapan memasak secara berurutan agar mudah diikuti di dapur.</p>
        </div>

        <button
          type="button"
          class="btn-app btn-app--ghost"
          :aria-expanded="showBulkSteps"
          :disabled="busy"
          @click="showBulkSteps = !showBulkSteps"
        >
          <ClipboardPaste :size="18" aria-hidden="true" />
          <span>{{ showBulkSteps ? 'Tutup tempel cepat' : 'Tempel daftar langkah' }}</span>
        </button>
      </div>

      <div v-if="showBulkSteps" class="recipe-form__bulk-box">
        <FormField
          v-slot="{ id, describedBy, invalid }"
          label="Tempel langkah memasak (satu langkah per baris)"
          hint="Nomor urut di awal baris (seperti 1. atau Langkah 1:) otomatis dirapikan."
          :error="bulkStepsError"
        >
          <textarea
            :id="id"
            v-model="bulkStepsText"
            class="field-input"
            rows="5"
            placeholder="1. Rebus ayam bersama daun salam selama 25 menit.&#10;2. Tumis bumbu halus hingga harum lalu masukkan ke kuah."
            :aria-describedby="describedBy"
            :aria-invalid="invalid || undefined"
            :disabled="busy"
          />
        </FormField>

        <div class="recipe-form__quick-cat-actions">
          <button
            type="button"
            class="btn-app btn-app--primary"
            :disabled="busy"
            @click="applyBulkSteps"
          >
            Masukkan ke daftar langkah
          </button>
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="busy"
            @click="showBulkSteps = false"
          >
            Batal
          </button>
        </div>
      </div>

      <p v-if="errors.steps" class="recipe-form__banner-error" role="alert">
        <CircleAlert :size="16" aria-hidden="true" />
        <span>{{ errors.steps }}</span>
      </p>

      <ol class="recipe-form__ordered-list">
        <li v-for="(step, index) in steps" :key="step.localKey" class="recipe-form__item-card">
          <div class="recipe-form__item-head">
            <span class="recipe-form__item-number">Langkah {{ index + 1 }}</span>
            <div class="recipe-form__item-controls">
              <button
                type="button"
                class="btn-app btn-app--ghost recipe-form__icon-btn"
                :disabled="busy || index === 0"
                :aria-label="`Geser langkah ${index + 1} ke atas`"
                @click="moveStepRow(index, -1)"
              >
                <ArrowUp :size="16" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="btn-app btn-app--ghost recipe-form__icon-btn"
                :disabled="busy || index === steps.length - 1"
                :aria-label="`Geser langkah ${index + 1} ke bawah`"
                @click="moveStepRow(index, 1)"
              >
                <ArrowDown :size="16" aria-hidden="true" />
              </button>
              <button
                type="button"
                class="btn-app btn-app--ghost recipe-form__icon-btn recipe-form__delete-btn"
                :disabled="busy || steps.length <= 1"
                :aria-label="`Hapus langkah ${index + 1}`"
                @click="removeStepRow(index)"
              >
                <Trash2 :size="16" aria-hidden="true" />
              </button>
            </div>
          </div>

          <FormField
            v-slot="{ id, describedBy, invalid }"
            :label="`Instruksi langkah ${index + 1}`"
            :error="errors.stepRows[index]"
            required
          >
            <textarea
              :id="id"
              v-model="step.instruction"
              data-step-instruction-input="true"
              class="field-input recipe-form__short-textarea"
              rows="3"
              maxlength="1000"
              placeholder="Contoh: Rebus ayam bersama daun salam dan serai dengan api kecil selama 25 menit hingga kaldu bening keluar."
              :aria-describedby="describedBy"
              :aria-invalid="invalid || undefined"
              :disabled="busy"
            />
          </FormField>
        </li>
      </ol>

      <div>
        <button type="button" class="btn-app btn-app--ghost" :disabled="busy" @click="addStepRow">
          <Plus :size="18" aria-hidden="true" />
          <span>Tambah langkah memasak</span>
        </button>
      </div>
    </section>

    <section class="card-surface recipe-form__section" aria-labelledby="section-notes-heading">
      <h2 id="section-notes-heading">Catatan tambahan</h2>
      <FormField
        v-slot="{ id }"
        label="Tips penyajian atau penyimpanan (opsional)"
      >
        <textarea
          :id="id"
          v-model="form.notes"
          class="field-input recipe-form__short-textarea"
          rows="3"
          maxlength="1000"
          placeholder="Contoh: Kuah bisa disimpan di kulkas hingga 2 hari, tambahkan perasan jeruk nipis sesaat sebelum disajikan."
          :disabled="busy"
        />
      </FormField>
    </section>

    <p v-if="hasValidationSummary" class="recipe-form__banner-error" role="alert">
      <CircleAlert :size="16" aria-hidden="true" />
      <span>Periksa kembali kolom bertanda merah sebelum menyimpan resep.</span>
    </p>

    <div class="recipe-form__footer">
      <button type="button" class="btn-app btn-app--ghost" :disabled="busy" @click="emit('cancel')">
        Batal
      </button>
      <button type="submit" class="btn-app btn-app--primary" :disabled="busy">
        {{ busy ? 'Menyimpan resep...' : submitLabel }}
      </button>
    </div>
  </form>
</template>

<style scoped>
.recipe-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.recipe-form__section {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.recipe-form__section h2 {
  font-size: var(--text-lg);
}

.recipe-form__section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.recipe-form__section-sub {
  margin-top: 2px;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.recipe-form__two-col,
.recipe-form__four-col {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

.recipe-form__category-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.recipe-form__quick-cat-toggle {
  align-self: flex-start;
  margin-top: var(--space-1);
}

.recipe-form__quick-cat-box,
.recipe-form__bulk-box {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.recipe-form__quick-cat-box {
  margin-top: var(--space-2);
  padding: var(--space-3);
}

.recipe-form__quick-cat-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.recipe-form__short-textarea {
  min-height: 5rem;
}

.recipe-form__checkbox {
  display: inline-flex;
  align-items: center;
  gap: var(--space-3);
  align-self: flex-start;
  min-height: var(--touch-target);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.recipe-form__checkbox input[type='checkbox'] {
  width: 1.25rem;
  height: 1.25rem;
  accent-color: var(--color-primary);
}

.recipe-form__ordered-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.recipe-form__item-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.recipe-form__item-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.recipe-form__item-number {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-primary-strong);
}

.recipe-form__item-controls {
  display: flex;
  gap: var(--space-2);
}

.recipe-form__icon-btn {
  min-width: var(--touch-target);
  padding-inline: var(--space-2);
}

.recipe-form__delete-btn {
  color: var(--color-danger-strong);
}

.recipe-form__ingredient-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.recipe-form__banner-error {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
}

.recipe-form__footer {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-3);
}

.recipe-form__footer .btn-app {
  width: 100%;
}

@media (min-width: 640px) {
  .recipe-form__two-col {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .recipe-form__four-col {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .recipe-form__ingredient-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .recipe-form__ingredient-name,
  .recipe-form__custom-unit,
  .recipe-form__ingredient-notes {
    grid-column: 1 / -1;
  }

  .recipe-form__footer {
    flex-direction: row;
    justify-content: flex-end;
  }

  .recipe-form__footer .btn-app {
    width: auto;
  }
}

@media (min-width: 960px) {
  .recipe-form__four-col {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .recipe-form__ingredient-grid {
    grid-template-columns: minmax(0, 2fr) minmax(0, 0.9fr) minmax(0, 1.1fr);
  }

  .recipe-form__ingredient-name {
    grid-column: auto;
  }

  .recipe-form__custom-unit,
  .recipe-form__ingredient-notes {
    grid-column: 1 / -1;
  }
}
</style>
