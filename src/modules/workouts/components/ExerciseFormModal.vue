<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { ImagePlus, LoaderCircle, Trash2, X } from 'lucide-vue-next'
import FormField from '@/components/common/FormField.vue'
import {
  EXERCISE_TYPES,
  type Exercise,
  type ExerciseCategory,
  type ExerciseInput,
  type ExerciseType
} from '@/modules/workouts/types/workout'

const props = defineProps<{
  open: boolean
  exercise: Exercise | null
  categories: ExerciseCategory[]
  existingMediaUrl?: string | null
  saving?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [
    payload: {
      input: ExerciseInput
      imageFile: File | null
      removeExistingMedia: boolean
    }
  ]
}>()

const form = reactive<{
  name: string
  exerciseType: ExerciseType
  categoryId: string
  muscleGroup: string
  equipment: string
  defaultDurationSeconds: string
  description: string
  instructions: string
}>({
  name: '',
  exerciseType: 'reps_weight',
  categoryId: '',
  muscleGroup: '',
  equipment: '',
  defaultDurationSeconds: '',
  description: '',
  instructions: ''
})

const selectedFile = ref<File | null>(null)
const localPreviewUrl = ref<string | null>(null)
const removeExistingMedia = ref(false)
const validationError = ref<string | null>(null)

const isEditing = computed(() => props.exercise !== null)
const selectedTypeMeta = computed(
  () => EXERCISE_TYPES.find((t) => t.value === form.exerciseType) ?? EXERCISE_TYPES[0]!
)

const displayPreviewUrl = computed(() => {
  if (localPreviewUrl.value) return localPreviewUrl.value
  if (!removeExistingMedia.value && props.existingMediaUrl) return props.existingMediaUrl
  return null
})

function revokeLocalPreview(): void {
  if (localPreviewUrl.value && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(localPreviewUrl.value)
  }
  localPreviewUrl.value = null
}

function hydrateForm(): void {
  revokeLocalPreview()
  selectedFile.value = null
  removeExistingMedia.value = false
  validationError.value = null

  if (props.exercise) {
    form.name = props.exercise.name
    form.exerciseType = props.exercise.exerciseType
    form.categoryId = props.exercise.categoryId ?? ''
    form.muscleGroup = props.exercise.muscleGroup ?? ''
    form.equipment = props.exercise.equipment ?? ''
    form.defaultDurationSeconds =
      props.exercise.defaultDurationSeconds !== null
        ? String(props.exercise.defaultDurationSeconds)
        : ''
    form.description = props.exercise.description ?? ''
    form.instructions = props.exercise.instructions ?? ''
  } else {
    form.name = ''
    form.exerciseType = 'reps_weight'
    form.categoryId = ''
    form.muscleGroup = ''
    form.equipment = ''
    form.defaultDurationSeconds = ''
    form.description = ''
    form.instructions = ''
  }
}

watch(
  () => [props.open, props.exercise?.id] as const,
  ([isOpen]) => {
    if (isOpen) {
      hydrateForm()
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  revokeLocalPreview()
})

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  input.value = ''

  if (!file) return
  revokeLocalPreview()
  selectedFile.value = file
  removeExistingMedia.value = false

  if (typeof URL.createObjectURL === 'function') {
    localPreviewUrl.value = URL.createObjectURL(file)
  }
}

function handleRemoveImage(): void {
  revokeLocalPreview()
  selectedFile.value = null
  if (props.exercise?.mediaPath) {
    removeExistingMedia.value = true
  }
}

function handleSubmit(): void {
  const trimmedName = form.name.trim()
  if (!trimmedName) {
    validationError.value = 'Nama gerakan wajib diisi.'
    return
  }

  let defaultDuration: number | null = null
  const rawDuration = String(form.defaultDurationSeconds ?? '').trim()
  if (rawDuration !== '') {
    const parsed = Number(rawDuration)
    if (!Number.isInteger(parsed) || parsed < 0) {
      validationError.value = 'Durasi bawaan harus berupa angka bulat 0 atau lebih.'
      return
    }
    defaultDuration = parsed
  }

  validationError.value = null
  emit('submit', {
    input: {
      id: props.exercise?.id ?? null,
      name: trimmedName,
      exerciseType: form.exerciseType,
      categoryId: form.categoryId || null,
      muscleGroup: form.muscleGroup.trim() || null,
      equipment: form.equipment.trim() || null,
      defaultDurationSeconds: defaultDuration,
      description: form.description.trim() || null,
      instructions: form.instructions.trim() || null,
      mediaPath: removeExistingMedia.value ? null : (props.exercise?.mediaPath ?? null)
    },
    imageFile: selectedFile.value,
    removeExistingMedia: removeExistingMedia.value
  })
}
</script>

<template>
  <div v-if="open" class="modal-backdrop-layer" role="presentation" @click.self="!saving && emit('close')">
    <div
      class="exercise-modal"
      role="dialog"
      aria-modal="true"
      :aria-label="isEditing ? 'Ubah gerakan latihan' : 'Tambah gerakan latihan'"
    >
      <header class="exercise-modal__header">
        <h2 class="exercise-modal__title">
          {{ isEditing ? 'Ubah Gerakan' : 'Tambah Gerakan Baru' }}
        </h2>
        <button
          type="button"
          class="btn-close-modal"
          aria-label="Tutup formulir"
          :disabled="saving"
          @click="emit('close')"
        >
          <X :size="20" aria-hidden="true" />
        </button>
      </header>

      <form class="exercise-modal__body" @submit.prevent="handleSubmit">
        <p v-if="validationError" class="form-error-banner" role="alert">
          {{ validationError }}
        </p>

        <FormField label="Nama gerakan" required>
          <template #default="{ id }">
            <input
              :id="id"
              v-model="form.name"
              type="text"
              class="form-control"
              placeholder="Contoh: Dumbbell Goblet Squat, Push-Up, Plank"
              maxlength="100"
              required
              :disabled="saving"
            />
          </template>
        </FormField>

        <FormField label="Tipe pengukuran" :hint="selectedTypeMeta.description" required>
          <template #default="{ id }">
            <select :id="id" v-model="form.exerciseType" class="form-select" :disabled="saving">
              <option v-for="item in EXERCISE_TYPES" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>
          </template>
        </FormField>

        <div class="field-grid">
          <FormField label="Kategori">
            <template #default="{ id }">
              <select :id="id" v-model="form.categoryId" class="form-select" :disabled="saving">
                <option value="">Tanpa kategori</option>
                <option v-for="cat in categories" :key="cat.id" :value="cat.id">
                  {{ cat.name }}
                </option>
              </select>
            </template>
          </FormField>

          <FormField label="Target otot">
            <template #default="{ id }">
              <input
                :id="id"
                v-model="form.muscleGroup"
                type="text"
                class="form-control"
                placeholder="Contoh: Kaki, Dada, Core"
                maxlength="80"
                :disabled="saving"
              />
            </template>
          </FormField>
        </div>

        <div class="field-grid">
          <FormField label="Peralatan">
            <template #default="{ id }">
              <input
                :id="id"
                v-model="form.equipment"
                type="text"
                class="form-control"
                placeholder="Contoh: Dumbbell, Matras, Tanpa Alat"
                maxlength="80"
                :disabled="saving"
              />
            </template>
          </FormField>

          <FormField
            v-if="form.exerciseType === 'duration'"
            label="Durasi bawaan (detik)"
            hint="Opsional, membantu saat menambahkan ke program."
          >
            <template #default="{ id }">
              <input
                :id="id"
                v-model="form.defaultDurationSeconds"
                type="number"
                min="0"
                step="5"
                class="form-control"
                placeholder="Contoh: 45"
                :disabled="saving"
              />
            </template>
          </FormField>
        </div>

        <FormField label="Deskripsi singkat">
          <template #default="{ id }">
            <input
              :id="id"
              v-model="form.description"
              type="text"
              class="form-control"
              placeholder="Manfaat atau ringkasan gerakan"
              maxlength="160"
              :disabled="saving"
            />
          </template>
        </FormField>

        <FormField label="Panduan / instruksi">
          <template #default="{ id }">
            <textarea
              :id="id"
              v-model="form.instructions"
              rows="3"
              class="form-control"
              placeholder="Catatan postur, napas, atau tips pelaksanaan..."
              :disabled="saving"
            />
          </template>
        </FormField>

        <div class="media-upload">
          <span class="media-upload__label">Foto referensi (opsional)</span>
          <div v-if="displayPreviewUrl" class="media-preview">
            <img :src="displayPreviewUrl" alt="Pratinjau referensi gerakan" class="media-preview__img" />
            <button
              type="button"
              class="btn-app btn-app--ghost btn-remove-media"
              :disabled="saving"
              @click="handleRemoveImage"
            >
              <Trash2 :size="16" aria-hidden="true" />
              <span>Hapus foto</span>
            </button>
          </div>
          <label class="upload-trigger" :class="{ 'is-disabled': saving }">
            <ImagePlus :size="18" aria-hidden="true" />
            <span>{{ displayPreviewUrl ? 'Ganti foto referensi' : 'Pilih foto (JPG, PNG, WebP)' }}</span>
            <input
              type="file"
              accept="image/webp,image/jpeg,image/png"
              class="sr-only"
              :disabled="saving"
              @change="onFileChange"
            />
          </label>
        </div>

        <footer class="exercise-modal__footer">
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="saving"
            @click="emit('close')"
          >
            Batal
          </button>
          <button type="submit" class="btn-app btn-app--primary" :disabled="saving">
            <LoaderCircle v-if="saving" class="spin" :size="18" aria-hidden="true" />
            <span>{{ isEditing ? 'Simpan Perubahan' : 'Simpan Gerakan' }}</span>
          </button>
        </footer>
      </form>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop-layer {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: var(--space-4);
  background: rgb(32 42 53 / 48%);
  overflow-y: auto;
}

.exercise-modal {
  width: min(36rem, 100%);
  max-height: calc(100dvh - 2 * var(--space-4));
  display: flex;
  flex-direction: column;
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.exercise-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.exercise-modal__title {
  font-size: var(--text-lg);
}

.btn-close-modal {
  display: inline-grid;
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
  border-radius: var(--radius-md);
}

.btn-close-modal:hover:not(:disabled) {
  background: var(--color-surface-muted);
  color: var(--color-heading);
}

.exercise-modal__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  overflow-y: auto;
}

.field-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

@media (min-width: 560px) {
  .field-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.form-control,
.form-select {
  min-height: var(--touch-target);
  border-radius: var(--radius-md);
  border-color: var(--color-border-strong);
}

textarea.form-control {
  min-height: 5.5rem;
}

.form-error-banner {
  padding: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
}

.media-upload {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.media-upload__label {
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.media-preview {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.media-preview__img {
  width: 5rem;
  height: 5rem;
  object-fit: cover;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
}

.upload-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  padding: var(--space-2) var(--space-4);
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-primary-strong);
  background: var(--color-primary-soft);
  border: 1px dashed var(--color-primary);
  border-radius: var(--radius-md);
  cursor: pointer;
}

.upload-trigger.is-disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.exercise-modal__footer {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

@media (min-width: 480px) {
  .exercise-modal__footer {
    flex-direction: row;
    justify-content: flex-end;
  }
}

.spin {
  animation: workout-spin 0.9s linear infinite;
}

@keyframes workout-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
