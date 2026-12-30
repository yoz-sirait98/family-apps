<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useId,
  useTemplateRef,
  watch
} from 'vue'
import {
  Camera,
  LoaderCircle,
  RotateCcw,
  ScanLine,
  Trash2,
  X
} from 'lucide-vue-next'
import AiActionButton from '@/components/common/AiActionButton.vue'
import AiDraftBanner from '@/components/common/AiDraftBanner.vue'
import FormField from '@/components/common/FormField.vue'
import type { FamilyMember } from '@/modules/household/types/household'
import { makeupAiService } from '@/modules/makeup/services/makeupAiService'
import {
  getEffectiveLimit,
  getPaoDeadline,
  validateMakeupInput
} from '@/modules/makeup/services/makeupService'
import {
  MAKEUP_CATEGORIES,
  PAO_PRESETS,
  type MakeupCategory,
  type MakeupItem,
  type MakeupSourceMode,
  type SaveMakeupWithPhotoInput
} from '@/modules/makeup/types/makeup'
import {
  prepareImageForAiVision,
  type AiVisionImagePayload
} from '@/modules/pantry/services/pantryService'
import { validateRecipeImageFile } from '@/modules/recipes/services/imageCompressionService'
import { isBrowserOffline } from '@/services/aiService'
import { formatMediumDate, getTodayIso } from '@/utils/date'

const props = withDefaults(
  defineProps<{
    open: boolean
    familyId: string
    members: FamilyMember[]
    initial?: MakeupItem | null
    existingPhotoUrl?: string | null
    startWithScan?: boolean
    saving?: boolean
  }>(),
  {
    initial: null,
    existingPhotoUrl: null,
    startWithScan: false,
    saving: false
  }
)

const emit = defineEmits<{
  close: []
  submit: [payload: SaveMakeupWithPhotoInput]
}>()

const titleId = useId()
const dialogRef = useTemplateRef<HTMLDialogElement>('dialog')
const brandInputRef = useTemplateRef<HTMLInputElement>('brandInput')
const primaryFileRef = useTemplateRef<HTMLInputElement>('primaryFileInput')
const backFileRef = useTemplateRef<HTMLInputElement>('backFileInput')

const form = reactive({
  memberId: '' as string,
  brand: '',
  productName: '',
  shade: '',
  category: 'face' as MakeupCategory,
  paoMonths: '' as string,
  isOpened: false,
  openedAt: '',
  expiresAt: '',
  batchCode: '',
  notes: '',
  sourceMode: 'manual' as MakeupSourceMode
})

const selectedPhotoFile = ref<File | null>(null)
const selectedPhotoPreviewUrl = ref<string | null>(null)
const backScanFile = ref<File | null>(null)
const backScanPreviewUrl = ref<string | null>(null)
const removePhoto = ref(false)

const ocrLoading = ref(false)
const ocrError = ref<string | null>(null)
const ocrNotes = ref<string | null>(null)
const ocrRemainingToday = ref<number | null>(null)
const ocrApplied = ref(false)

const validationError = ref<string | null>(null)

const isEditing = computed(() => Boolean(props.initial))
const isOffline = computed(() => isBrowserOffline())
const activeMembers = computed(() => props.members.filter((m) => m.isActive))

let triggerElement: HTMLElement | null = null

function revokeUrl(url: string | null): void {
  if (url && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url)
  }
}

function setPrimaryPhotoFile(file: File | null): void {
  revokeUrl(selectedPhotoPreviewUrl.value)
  selectedPhotoFile.value = file
  selectedPhotoPreviewUrl.value =
    file && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null
}

function setBackScanFile(file: File | null): void {
  revokeUrl(backScanPreviewUrl.value)
  backScanFile.value = file
  backScanPreviewUrl.value =
    file && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null
}

function hydrateForm(): void {
  validationError.value = null
  ocrError.value = null
  ocrNotes.value = null
  ocrRemainingToday.value = null
  ocrApplied.value = false
  removePhoto.value = false
  setPrimaryPhotoFile(null)
  setBackScanFile(null)

  if (props.initial) {
    form.memberId = props.initial.memberId ?? ''
    form.brand = props.initial.brand
    form.productName = props.initial.productName
    form.shade = props.initial.shade ?? ''
    form.category = props.initial.category
    form.paoMonths = props.initial.paoMonths !== null ? String(props.initial.paoMonths) : ''
    form.isOpened = props.initial.openedAt !== null
    form.openedAt = props.initial.openedAt ?? ''
    form.expiresAt = props.initial.expiresAt ?? ''
    form.batchCode = props.initial.batchCode ?? ''
    form.notes = props.initial.notes ?? ''
    form.sourceMode = props.initial.sourceMode
  } else {
    form.memberId = activeMembers.value.length === 1 ? activeMembers.value[0]!.id : ''
    form.brand = ''
    form.productName = ''
    form.shade = ''
    form.category = 'face'
    form.paoMonths = '12'
    form.isOpened = false
    form.openedAt = getTodayIso()
    form.expiresAt = ''
    form.batchCode = ''
    form.notes = ''
    form.sourceMode = 'manual'
  }
}

const activePrimaryPreviewUrl = computed<string | null>(() => {
  if (selectedPhotoPreviewUrl.value) return selectedPhotoPreviewUrl.value
  if (removePhoto.value) return null
  return props.existingPhotoUrl
})

const parsedPaoMonths = computed<number | null>(() => {
  const raw = form.paoMonths.trim()
  if (!raw) return null
  const num = Number(raw)
  return Number.isInteger(num) && num >= 1 ? num : null
})

const previewEffectiveLimit = computed(() => {
  const openedAt = form.isOpened && form.openedAt ? form.openedAt : null
  const paoDeadline = getPaoDeadline({ openedAt, paoMonths: parsedPaoMonths.value })
  const effective = getEffectiveLimit({
    openedAt,
    paoMonths: parsedPaoMonths.value,
    expiresAt: form.expiresAt || null
  })
  return { openedAt, paoDeadline, effective }
})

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
    if (!props.startWithScan) {
      brandInputRef.value?.focus()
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
  revokeUrl(selectedPhotoPreviewUrl.value)
  revokeUrl(backScanPreviewUrl.value)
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
  } else {
    revokeUrl(selectedPhotoPreviewUrl.value)
    revokeUrl(backScanPreviewUrl.value)
  }
})

function requestClose(): void {
  if (!props.saving && !ocrLoading.value) {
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

function onPrimaryPhotoChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  input.value = ''
  if (!file) return

  try {
    validateRecipeImageFile(file)
    ocrError.value = null
    removePhoto.value = false
    setPrimaryPhotoFile(file)
  } catch (err) {
    ocrError.value = err instanceof Error ? err.message : 'Foto tidak dapat digunakan.'
  }
}

function onBackScanChange(event: Event): void {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  input.value = ''
  if (!file) return

  try {
    validateRecipeImageFile(file)
    ocrError.value = null
    setBackScanFile(file)
  } catch (err) {
    ocrError.value = err instanceof Error ? err.message : 'Foto belakang tidak dapat digunakan.'
  }
}

function setOpenedPresetMonthsAgo(monthsAgo: number): void {
  form.isOpened = true
  const today = getTodayIso()
  if (monthsAgo === 0) {
    form.openedAt = today
    return
  }
  const [y, m, d] = today.split('-').map(Number)
  if (!y || !m || !d) return
  const totalMonths = y * 12 + (m - 1) - monthsAgo
  const targetYear = Math.floor(totalMonths / 12)
  const targetMonth = ((totalMonths % 12) + 12) % 12
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  const clampedDay = Math.min(d, maxDay)
  const mm = String(targetMonth + 1).padStart(2, '0')
  const dd = String(clampedDay).padStart(2, '0')
  form.openedAt = `${targetYear}-${mm}-${dd}`
}

async function handleRunOcr(): Promise<void> {
  if (!selectedPhotoFile.value && !backScanFile.value) {
    ocrError.value = 'Pilih minimal 1 foto kemasan produk untuk dibaca oleh AI.'
    return
  }

  ocrLoading.value = true
  ocrError.value = null
  try {
    const images: AiVisionImagePayload[] = []
    if (selectedPhotoFile.value) {
      images.push(await prepareImageForAiVision(selectedPhotoFile.value))
    }
    if (backScanFile.value) {
      images.push(await prepareImageForAiVision(backScanFile.value))
    }

    const res = await makeupAiService.scanProductPhotos(props.familyId, { images })
    const draft = res.data.draft
    ocrRemainingToday.value = res.meta.remainingToday

    if (draft.brand) form.brand = draft.brand
    if (draft.productName) form.productName = draft.productName
    if (draft.shade) form.shade = draft.shade
    if (draft.category) form.category = draft.category
    if (draft.paoMonths !== null) form.paoMonths = String(draft.paoMonths)
    if (draft.expiresAt) form.expiresAt = draft.expiresAt
    if (draft.batchCode) form.batchCode = draft.batchCode
    form.sourceMode = 'ai_ocr'

    ocrNotes.value =
      draft.ocrNotes ??
      'Isian terisi otomatis dari foto. Periksa kembali nama merek, produk, dan tanggal sebelum menyimpan.'
    ocrApplied.value = true
  } catch (err) {
    ocrError.value = err instanceof Error ? err.message : 'Gagal membaca foto dengan AI.'
  } finally {
    ocrLoading.value = false
  }
}

function handleSubmit(): void {
  const paoNum = form.paoMonths.trim() ? Number(form.paoMonths.trim()) : null
  const openedAtValue = form.isOpened && form.openedAt ? form.openedAt : null

  const payload: SaveMakeupWithPhotoInput = {
    memberId: form.memberId || null,
    brand: form.brand.trim(),
    productName: form.productName.trim(),
    shade: form.shade.trim() || null,
    category: form.category,
    paoMonths: paoNum,
    openedAt: openedAtValue,
    expiresAt: form.expiresAt || null,
    batchCode: form.batchCode.trim() || null,
    notes: form.notes.trim() || null,
    sourceMode: form.sourceMode,
    existingPhotoPath: props.initial?.photoPath ?? null,
    newPhotoFile: selectedPhotoFile.value,
    removePhoto: removePhoto.value
  }

  const err = validateMakeupInput(payload)
  if (err) {
    validationError.value = err
    return
  }

  if (form.isOpened && !openedAtValue) {
    validationError.value = 'Pilih tanggal pertama kali produk dibuka.'
    return
  }

  validationError.value = null
  emit('submit', payload)
}
</script>

<template>
  <dialog
    ref="dialog"
    class="makeup-dialog"
    :aria-labelledby="titleId"
    :aria-busy="saving || ocrLoading ? 'true' : undefined"
    @cancel="onNativeCancel"
    @keydown="onKeydown"
    @click="onDialogClick"
  >
    <div class="makeup-dialog__panel">
      <header class="makeup-dialog__header">
        <h2 :id="titleId" class="makeup-dialog__title">
          {{ isEditing ? 'Ubah Produk Makeup' : 'Catat Produk Makeup' }}
        </h2>
        <button
          type="button"
          class="makeup-dialog__close"
          aria-label="Tutup formulir produk makeup"
          :disabled="saving || ocrLoading"
          @click="requestClose"
        >
          <X :size="20" aria-hidden="true" />
        </button>
      </header>

      <form class="makeup-dialog__body" @submit.prevent="handleSubmit">
        <p v-if="validationError" class="makeup-dialog__error" role="alert">
          {{ validationError }}
        </p>

        <!-- Bagian Foto & OCR AI -->
        <section class="ocr-box" aria-label="Foto produk dan baca otomatis AI">
          <div class="ocr-box__head">
            <div>
              <h3>Foto Produk &amp; Baca Otomatis AI</h3>
              <p>
                Unggah foto kemasan depan (dan foto bagian belakang jika simbol 12M atau EXP ada di sisi lain). Hasil tetap bisa diubah manual.
              </p>
            </div>
          </div>

          <div class="photo-slots">
            <div class="photo-slot">
              <div class="photo-preview" :class="{ 'is-empty': !activePrimaryPreviewUrl }">
                <img
                  v-if="activePrimaryPreviewUrl"
                  :src="activePrimaryPreviewUrl"
                  alt="Pratinjau foto utama produk makeup"
                  width="240"
                  height="240"
                />
                <div v-else class="photo-placeholder">
                  <Camera :size="24" aria-hidden="true" />
                  <span>Foto produk (disimpan)</span>
                </div>
              </div>

              <input
                ref="primaryFileInput"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="sr-only"
                :disabled="saving || ocrLoading"
                @change="onPrimaryPhotoChange"
              />

              <div class="photo-slot__actions">
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  :disabled="saving || ocrLoading"
                  @click="primaryFileRef?.click()"
                >
                  <Camera :size="16" aria-hidden="true" />
                  <span>{{ activePrimaryPreviewUrl ? 'Ganti foto' : 'Pilih foto' }}</span>
                </button>
                <button
                  v-if="selectedPhotoFile"
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  :disabled="saving || ocrLoading"
                  @click="setPrimaryPhotoFile(null)"
                >
                  <RotateCcw :size="16" aria-hidden="true" />
                  <span>Batal</span>
                </button>
                <button
                  v-else-if="props.initial?.photoPath && !removePhoto"
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  :disabled="saving || ocrLoading"
                  @click="removePhoto = true"
                >
                  <Trash2 :size="16" aria-hidden="true" />
                  <span>Hapus foto</span>
                </button>
              </div>
            </div>

            <div class="photo-slot">
              <div class="photo-preview" :class="{ 'is-empty': !backScanPreviewUrl }">
                <img
                  v-if="backScanPreviewUrl"
                  :src="backScanPreviewUrl"
                  alt="Pratinjau foto label belakang produk"
                  width="240"
                  height="240"
                />
                <div v-else class="photo-placeholder">
                  <ScanLine :size="24" aria-hidden="true" />
                  <span>Foto belakang / label 12M &amp; EXP (opsional untuk OCR)</span>
                </div>
              </div>

              <input
                ref="backFileInput"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="sr-only"
                :disabled="saving || ocrLoading"
                @change="onBackScanChange"
              />

              <div class="photo-slot__actions">
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  :disabled="saving || ocrLoading"
                  @click="backFileRef?.click()"
                >
                  <ScanLine :size="16" aria-hidden="true" />
                  <span>{{ backScanFile ? 'Ganti foto label' : 'Tambah foto label' }}</span>
                </button>
                <button
                  v-if="backScanFile"
                  type="button"
                  class="btn-app btn-app--ghost btn-app--sm"
                  :disabled="saving || ocrLoading"
                  @click="setBackScanFile(null)"
                >
                  <X :size="16" aria-hidden="true" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          </div>

          <div class="ocr-box__cta">
            <AiActionButton
              label="Isi Otomatis dari Foto (AI)"
              loading-label="Membaca kemasan..."
              :loading="ocrLoading"
              :offline="isOffline"
              :disabled="!selectedPhotoFile && !backScanFile"
              @click="handleRunOcr"
            />
          </div>

          <p v-if="ocrError" class="makeup-dialog__error" role="alert">
            {{ ocrError }}
          </p>

          <AiDraftBanner
            v-if="ocrApplied"
            title="Isian otomatis dari AI siap diperiksa"
            :message="ocrNotes ?? 'Periksa nama merek, nama produk, dan angka PAO/EXP sebelum menyimpan.'"
            :remaining-today="ocrRemainingToday"
          />
        </section>

        <!-- Identitas Produk -->
        <div class="makeup-dialog__grid">
          <FormField label="Merek (Brand)" required>
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                ref="brandInput"
                v-model="form.brand"
                type="text"
                class="field-input"
                placeholder="Mis. Wardah, Maybelline, Somethinc"
                maxlength="120"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
            </template>
          </FormField>

          <FormField label="Kategori">
            <template #default="{ id, describedBy }">
              <select
                :id="id"
                v-model="form.category"
                class="field-input"
                :aria-describedby="describedBy"
                :disabled="saving"
              >
                <option v-for="cat in MAKEUP_CATEGORIES" :key="cat.value" :value="cat.value">
                  {{ cat.label }}
                </option>
              </select>
            </template>
          </FormField>
        </div>

        <div class="makeup-dialog__grid">
          <FormField label="Nama produk" required>
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                v-model="form.productName"
                type="text"
                class="field-input"
                placeholder="Mis. Fit Me Matte + Poreless Foundation"
                maxlength="180"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
            </template>
          </FormField>

          <FormField label="Shade / varian" hint="Opsional, mis. 128 Warm Nude atau 30 ml.">
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                v-model="form.shade"
                type="text"
                class="field-input"
                placeholder="Mis. 03 Velvet Rose"
                maxlength="120"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
            </template>
          </FormField>
        </div>

        <!-- Batas Pakai (PAO + EXP) -->
        <section class="limit-box" aria-label="Pengaturan batas pakai dan tanggal buka">
          <h3>Batas Pakai &amp; Tanggal Buka</h3>

          <div class="makeup-dialog__grid">
            <FormField
              label="Batas setelah dibuka (PAO, bulan)"
              hint="Lihat simbol toples terbuka di kemasan, mis. 6M, 12M, atau 24M."
            >
              <template #default="{ id, describedBy }">
                <div class="pao-field">
                  <input
                    :id="id"
                    v-model="form.paoMonths"
                    type="number"
                    min="1"
                    max="120"
                    step="1"
                    class="field-input"
                    placeholder="Mis. 12"
                    :aria-describedby="describedBy"
                    :disabled="saving"
                  />
                  <div class="chip-row" role="group" aria-label="Pilihan cepat PAO">
                    <button
                      v-for="months in PAO_PRESETS"
                      :key="months"
                      type="button"
                      class="preset-chip"
                      :class="{ 'is-active': form.paoMonths === String(months) }"
                      :disabled="saving"
                      @click="form.paoMonths = String(months)"
                    >
                      {{ months }}M
                    </button>
                    <button
                      v-if="form.paoMonths"
                      type="button"
                      class="preset-chip"
                      :disabled="saving"
                      @click="form.paoMonths = ''"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>
              </template>
            </FormField>

            <FormField
              label="Tanggal EXP kemasan"
              hint="Tanggal kedaluwarsa pabrik (EXP / Best Before), jika tertera."
            >
              <template #default="{ id, describedBy }">
                <input
                  :id="id"
                  v-model="form.expiresAt"
                  type="date"
                  class="field-input"
                  :aria-describedby="describedBy"
                  :disabled="saving"
                />
              </template>
            </FormField>
          </div>

          <div class="opened-toggle">
            <label class="opened-check">
              <input v-model="form.isOpened" type="checkbox" :disabled="saving" />
              <span>Kemasan sudah dibuka</span>
            </label>
            <p class="opened-hint">
              Biarkan tidak dicentang jika produk masih segel atau stok cadangan.
            </p>
          </div>

          <div v-if="form.isOpened" class="opened-date-panel">
            <FormField label="Tanggal pertama kali dibuka" required>
              <template #default="{ id, describedBy }">
                <input
                  :id="id"
                  v-model="form.openedAt"
                  type="date"
                  class="field-input"
                  :aria-describedby="describedBy"
                  :disabled="saving"
                />
              </template>
            </FormField>

            <div class="chip-row" role="group" aria-label="Perkiraan kapan dibuka">
              <button
                type="button"
                class="preset-chip"
                :disabled="saving"
                @click="setOpenedPresetMonthsAgo(0)"
              >
                Hari ini
              </button>
              <button
                type="button"
                class="preset-chip"
                :disabled="saving"
                @click="setOpenedPresetMonthsAgo(1)"
              >
                1 bln lalu
              </button>
              <button
                type="button"
                class="preset-chip"
                :disabled="saving"
                @click="setOpenedPresetMonthsAgo(3)"
              >
                3 bln lalu
              </button>
              <button
                type="button"
                class="preset-chip"
                :disabled="saving"
                @click="setOpenedPresetMonthsAgo(6)"
              >
                6 bln lalu
              </button>
            </div>
          </div>

          <div class="limit-preview" aria-live="polite">
            <p v-if="previewEffectiveLimit.effective">
              <strong>Batas maksimal pakai:</strong>
              {{ formatMediumDate(previewEffectiveLimit.effective.date) }}
              <span v-if="previewEffectiveLimit.effective.reason === 'pao'">
                (mengikuti batas PAO {{ parsedPaoMonths }}M sejak dibuka)
              </span>
              <span v-else-if="previewEffectiveLimit.effective.reason === 'exp'">
                (mengikuti tanggal EXP kemasan)
              </span>
              <span v-else>(PAO dan EXP jatuh di tanggal yang sama)</span>
            </p>
            <p v-else-if="!form.isOpened && parsedPaoMonths">
              Produk belum dibuka. Batas pakai {{ parsedPaoMonths }} bulan akan dihitung otomatis saat dibuka.
            </p>
            <p v-else>
              Isi PAO (mis. 12M) atau tanggal EXP kemasan agar batas pakai bisa dihitung.
            </p>
          </div>
        </section>

        <!-- Pemilik, Batch Code & Catatan -->
        <div class="makeup-dialog__grid">
          <FormField v-if="activeMembers.length > 0" label="Pemilik (opsional)">
            <template #default="{ id, describedBy }">
              <select
                :id="id"
                v-model="form.memberId"
                class="field-input"
                :aria-describedby="describedBy"
                :disabled="saving"
              >
                <option value="">Keluarga / tidak ditentukan</option>
                <option v-for="member in activeMembers" :key="member.id" :value="member.id">
                  {{ member.displayName }}
                </option>
              </select>
            </template>
          </FormField>

          <FormField label="Kode batch (opsional)" hint="Tercetak di bawah botol atau lipstik.">
            <template #default="{ id, describedBy }">
              <input
                :id="id"
                v-model="form.batchCode"
                type="text"
                class="field-input"
                placeholder="Mis. 72X401"
                maxlength="60"
                :aria-describedby="describedBy"
                :disabled="saving"
              />
            </template>
          </FormField>
        </div>

        <FormField label="Catatan (opsional)" hint="Mis. simpan di tempat sejuk atau beli di toko resmi.">
          <template #default="{ id, describedBy }">
            <textarea
              :id="id"
              v-model="form.notes"
              rows="2"
              class="field-input"
              placeholder="Catatan tambahan..."
              maxlength="400"
              :aria-describedby="describedBy"
              :disabled="saving"
            />
          </template>
        </FormField>

        <footer class="makeup-dialog__footer">
          <button
            type="button"
            class="btn-app btn-app--ghost"
            :disabled="saving || ocrLoading"
            @click="requestClose"
          >
            Batal
          </button>
          <button type="submit" class="btn-app btn-app--primary" :disabled="saving || ocrLoading">
            <LoaderCircle v-if="saving" class="makeup-dialog__spin" :size="18" aria-hidden="true" />
            <span>{{ isEditing ? 'Simpan Perubahan' : 'Simpan Produk' }}</span>
          </button>
        </footer>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
/* Bayangan dalam dipakai karena dialog mengambang di atas halaman utama */
.makeup-dialog {
  width: min(44rem, calc(100vw - 2 * var(--space-4)));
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

.makeup-dialog::backdrop {
  background: rgb(32 42 53 / 48%);
}

.makeup-dialog__panel {
  display: flex;
  flex-direction: column;
  max-height: calc(100dvh - 2 * var(--space-4));
}

.makeup-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.makeup-dialog__title {
  font-size: var(--text-lg);
}

.makeup-dialog__close {
  display: inline-grid;
  place-items: center;
  width: var(--touch-target);
  height: var(--touch-target);
  color: var(--color-text-muted);
  background: transparent;
  border: 0;
  border-radius: var(--radius-md);
}

.makeup-dialog__close:hover:not(:disabled) {
  color: var(--color-heading);
  background: var(--color-surface-muted);
}

.makeup-dialog__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  overflow-y: auto;
}

.makeup-dialog__grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-4);
}

.makeup-dialog__error {
  padding: var(--space-3);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-danger-strong);
  background: var(--color-danger-soft);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius-md);
}

.ocr-box {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--tone-rose);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.ocr-box__head h3,
.limit-box h3 {
  font-size: var(--text-base);
}

.ocr-box__head p {
  margin-top: 2px;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.photo-slots {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--space-3);
}

.photo-slot {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.photo-preview {
  width: 100%;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-md);
}

.photo-preview.is-empty {
  border-style: dashed;
}

.photo-preview img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.photo-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  width: 100%;
  height: 100%;
  padding: var(--space-3);
  text-align: center;
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.photo-slot__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.ocr-box__cta {
  display: flex;
  justify-content: flex-start;
}

.limit-box {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.pao-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.preset-chip {
  min-height: var(--touch-target);
  padding: var(--space-1) var(--space-3);
  font-family: var(--font-body);
  font-size: var(--text-xs);
  font-weight: 700;
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1.5px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  transition: background-color var(--duration-fast), border-color var(--duration-fast), color var(--duration-fast);
}

.preset-chip:hover:not(:disabled) {
  background: var(--color-primary-soft);
  border-color: var(--color-primary);
}

.preset-chip.is-active {
  color: var(--color-on-primary);
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.opened-toggle {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.opened-check {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--touch-target);
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-heading);
}

.opened-check input {
  width: 1.25rem;
  height: 1.25rem;
  accent-color: var(--color-primary);
}

.opened-hint {
  font-size: var(--text-xs);
  color: var(--color-text-muted);
}

.opened-date-panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.limit-preview {
  padding: var(--space-3);
  font-size: var(--text-sm);
  color: var(--color-heading);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.makeup-dialog__footer {
  display: flex;
  flex-direction: column-reverse;
  gap: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-border);
}

.makeup-dialog__spin {
  animation: makeup-modal-spin 0.9s linear infinite;
}

@keyframes makeup-modal-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (min-width: 600px) {
  .photo-slots,
  .makeup-dialog__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .makeup-dialog__footer {
    flex-direction: row;
    justify-content: flex-end;
  }
}
</style>
