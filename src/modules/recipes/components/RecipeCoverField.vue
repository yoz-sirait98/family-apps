<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { CircleAlert, ImagePlus, RotateCcw, Trash2, Upload } from 'lucide-vue-next'
import { validateRecipeImageFile } from '@/modules/recipes/services/imageCompressionService'

const props = withDefaults(
  defineProps<{
    existingCoverUrl: string | null
    existingCoverPath: string | null
    selectedFile: File | null
    removeCover: boolean
    disabled?: boolean
  }>(),
  {
    disabled: false
  }
)

const emit = defineEmits<{
  select: [file: File]
  clearSelection: []
  markRemove: []
  undoRemove: []
}>()

const fileInputId = useId()
const fileInputRef = ref<HTMLInputElement | null>(null)
const localError = ref<string | null>(null)
const previewBlobUrl = ref<string | null>(null)

function revokePreviewUrl(): void {
  if (previewBlobUrl.value && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(previewBlobUrl.value)
  }
  previewBlobUrl.value = null
}

watch(
  () => props.selectedFile,
  (file) => {
    revokePreviewUrl()
    if (file && typeof URL.createObjectURL === 'function') {
      previewBlobUrl.value = URL.createObjectURL(file)
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  revokePreviewUrl()
})

const activePreviewUrl = computed<string | null>(() => {
  if (previewBlobUrl.value) return previewBlobUrl.value
  if (props.removeCover) return null
  return props.existingCoverUrl
})

const hasExistingCover = computed(() => Boolean(props.existingCoverPath))

function onFileChange(event: Event): void {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0] ?? null
  target.value = ''

  if (!file) return

  try {
    validateRecipeImageFile(file)
    localError.value = null
    emit('select', file)
  } catch (err) {
    localError.value = err instanceof Error ? err.message : 'Foto tidak dapat digunakan.'
  }
}

function triggerFileDialog(): void {
  if (props.disabled) return
  fileInputRef.value?.click()
}

function handleClearSelection(): void {
  localError.value = null
  emit('clearSelection')
}

function handleMarkRemove(): void {
  localError.value = null
  emit('markRemove')
}
</script>

<template>
  <div class="cover-field">
    <div class="cover-field__header">
      <label :for="fileInputId" class="cover-field__label">Foto masakan (opsional)</label>
      <span class="cover-field__hint">Format JPG, PNG, atau WebP (otomatis dikompresi, maks. 5 MB).</span>
    </div>

    <div class="cover-field__preview-frame" :class="{ 'is-empty': !activePreviewUrl }">
      <img
        v-if="activePreviewUrl"
        :src="activePreviewUrl"
        alt="Pratinjau foto sampul resep"
        width="640"
        height="400"
        class="cover-field__image"
      />
      <div v-else class="cover-field__placeholder">
        <!-- Ikon bingkai gambar menandakan area unggah foto masakan yang masih kosong -->
        <ImagePlus :size="28" aria-hidden="true" />
        <p v-if="removeCover && hasExistingCover">Foto sampul akan dihapus saat perubahan disimpan.</p>
        <p v-else-if="hasExistingCover && !existingCoverUrl">Foto sampul tersimpan di ruang privat keluarga.</p>
        <p v-else>Belum ada foto masakan dipilih.</p>
      </div>
    </div>

    <input
      :id="fileInputId"
      ref="fileInputRef"
      type="file"
      accept="image/webp,image/jpeg,image/png"
      class="sr-only"
      :disabled="disabled"
      @change="onFileChange"
    />

    <div class="cover-field__actions">
      <button type="button" class="btn-app btn-app--ghost" :disabled="disabled" @click="triggerFileDialog">
        <Upload :size="18" aria-hidden="true" />
        <span>{{ activePreviewUrl || hasExistingCover ? 'Ganti foto' : 'Pilih foto' }}</span>
      </button>

      <button
        v-if="selectedFile"
        type="button"
        class="btn-app btn-app--ghost"
        :disabled="disabled"
        @click="handleClearSelection"
      >
        <RotateCcw :size="18" aria-hidden="true" />
        <span>Batalkan foto baru</span>
      </button>

      <button
        v-else-if="hasExistingCover && !removeCover"
        type="button"
        class="btn-app btn-app--ghost cover-field__remove-btn"
        :disabled="disabled"
        @click="handleMarkRemove"
      >
        <Trash2 :size="18" aria-hidden="true" />
        <span>Hapus foto</span>
      </button>

      <button
        v-else-if="hasExistingCover && removeCover"
        type="button"
        class="btn-app btn-app--ghost"
        :disabled="disabled"
        @click="emit('undoRemove')"
      >
        <RotateCcw :size="18" aria-hidden="true" />
        <span>Urungkan hapus foto</span>
      </button>
    </div>

    <p v-if="selectedFile" class="cover-field__file-meta">
      File dipilih: <strong>{{ selectedFile.name }}</strong>
    </p>

    <p v-if="localError" class="cover-field__error" role="alert">
      <CircleAlert :size="16" aria-hidden="true" />
      <span>{{ localError }}</span>
    </p>
  </div>
</template>

<style scoped>
.cover-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.cover-field__header {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cover-field__label {
  align-self: flex-start;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.cover-field__hint,
.cover-field__file-meta {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.cover-field__preview-frame {
  position: relative;
  width: 100%;
  max-width: 28rem;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background: var(--tone-peach);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
}

.cover-field__preview-frame.is-empty {
  border-style: dashed;
}

.cover-field__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-field__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  height: 100%;
  padding: var(--space-4);
  text-align: center;
  font-size: var(--text-sm);
  color: var(--color-text-muted);
}

.cover-field__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.cover-field__remove-btn {
  color: var(--color-danger-strong);
  border-color: var(--color-danger);
}

.cover-field__remove-btn:hover:not(:disabled) {
  color: var(--color-danger-active);
  background: var(--color-danger-soft);
  border-color: var(--color-danger-strong);
}

.cover-field__error {
  display: flex;
  align-items: flex-start;
  gap: var(--space-1);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-danger);
}
</style>
