import type { PreparedExerciseImage } from '@/modules/workouts/repositories/exerciseStorageRepository'
import {
  EXERCISE_TYPES,
  type Exercise,
  type ExerciseFilterOptions,
  type ExerciseInput,
  type ExerciseType,
  type SaveWorkoutPlanInput,
  type WorkoutPlanFilterOptions,
  type WorkoutPlanItem,
  type WorkoutPlanSummary
} from '@/modules/workouts/types/workout'

export const ALLOWED_EXERCISE_IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const
export type AllowedExerciseImageType = (typeof ALLOWED_EXERCISE_IMAGE_TYPES)[number]

export const MAX_RAW_EXERCISE_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_UPLOAD_EXERCISE_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_DIMENSION_PX = 1600
const WEBP_QUALITY = 0.82

export function getExerciseTypeLabel(type: ExerciseType): string {
  return EXERCISE_TYPES.find((t) => t.value === type)?.label ?? 'Repetisi & Beban'
}

export function getExerciseTypeShortLabel(type: ExerciseType): string {
  return EXERCISE_TYPES.find((t) => t.value === type)?.shortLabel ?? 'Beban'
}

export function formatDurationSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds <= 0) return ''
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  if (mins === 0) return `${secs} dtk`
  if (secs === 0) return `${mins} mnt`
  return `${mins} mnt ${secs} dtk`
}

export function formatPlanItemTarget(
  item: Pick<
    WorkoutPlanItem,
    'exerciseType' | 'setsCount' | 'repsCount' | 'durationSeconds' | 'targetWeightKg' | 'restSeconds'
  >
): string {
  const parts: string[] = []

  if (item.exerciseType === 'duration') {
    const dur = formatDurationSeconds(item.durationSeconds)
    if (item.setsCount && dur) {
      parts.push(`${item.setsCount} set × ${dur}`)
    } else if (dur) {
      parts.push(dur)
    } else if (item.setsCount) {
      parts.push(`${item.setsCount} set`)
    }
  } else {
    if (item.setsCount && item.repsCount) {
      parts.push(`${item.setsCount} set × ${item.repsCount} rep`)
    } else if (item.setsCount) {
      parts.push(`${item.setsCount} set`)
    } else if (item.repsCount) {
      parts.push(`${item.repsCount} rep`)
    }

    if (item.exerciseType === 'reps_weight' && item.targetWeightKg !== null && item.targetWeightKg > 0) {
      const formattedWeight = Number.isInteger(item.targetWeightKg)
        ? String(item.targetWeightKg)
        : String(Number(item.targetWeightKg.toFixed(2)))
      parts.push(`${formattedWeight} kg`)
    }
  }

  if (item.restSeconds && item.restSeconds > 0) {
    parts.push(`istirahat ${formatDurationSeconds(item.restSeconds)}`)
  }

  return parts.length > 0 ? parts.join(' · ') : 'Target fleksibel'
}

export function filterExercises(exercises: Exercise[], options: ExerciseFilterOptions): Exercise[] {
  const normalizedQuery = options.query.trim().toLowerCase()

  return exercises.filter((ex) => {
    if (options.categoryFilter === 'uncategorized') {
      if (ex.categoryId !== null) return false
    } else if (options.categoryFilter !== 'all') {
      if (ex.categoryId !== options.categoryFilter) return false
    }

    if (options.typeFilter !== 'all' && ex.exerciseType !== options.typeFilter) {
      return false
    }

    if (normalizedQuery) {
      const haystack = [ex.name, ex.muscleGroup ?? '', ex.equipment ?? '', ex.description ?? '']
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(normalizedQuery)) return false
    }

    return true
  })
}

export function filterWorkoutPlans(
  plans: WorkoutPlanSummary[],
  options: WorkoutPlanFilterOptions
): WorkoutPlanSummary[] {
  const normalizedQuery = options.query.trim().toLowerCase()

  return plans.filter((plan) => {
    if (options.activeOnly && !plan.isActive) {
      return false
    }

    if (options.memberFilter === 'family') {
      if (plan.memberId !== null) return false
    } else if (options.memberFilter !== 'all') {
      if (plan.memberId !== options.memberFilter) return false
    }

    if (normalizedQuery) {
      const haystack = [plan.name, plan.goal ?? '', plan.description ?? ''].join(' ').toLowerCase()
      if (!haystack.includes(normalizedQuery)) return false
    }

    return true
  })
}

export function validateExerciseInput(input: ExerciseInput): string | null {
  if (!input.name.trim()) {
    return 'Nama gerakan wajib diisi.'
  }

  if (input.defaultDurationSeconds !== null && input.defaultDurationSeconds < 0) {
    return 'Durasi bawaan tidak boleh negatif.'
  }

  return null
}

export function validateWorkoutPlanInput(input: SaveWorkoutPlanInput): string | null {
  if (!input.name.trim()) {
    return 'Nama program latihan wajib diisi.'
  }

  if (input.estimatedDurationMinutes !== null && input.estimatedDurationMinutes < 0) {
    return 'Estimasi durasi latihan tidak boleh negatif.'
  }

  if (input.items.length === 0) {
    return 'Tambahkan minimal 1 gerakan ke dalam program latihan.'
  }

  if (input.items.length > 100) {
    return 'Program latihan maksimal berisi 100 gerakan.'
  }

  for (let i = 0; i < input.items.length; i += 1) {
    const item = input.items[i]
    if (!item || !item.exerciseId.trim()) {
      return `Pilih gerakan pada urutan ke-${i + 1}.`
    }
    if (item.setsCount !== null && item.setsCount <= 0) {
      return `Jumlah set pada urutan ke-${i + 1} harus lebih dari 0.`
    }
    if (item.repsCount !== null && item.repsCount <= 0) {
      return `Jumlah repetisi pada urutan ke-${i + 1} harus lebih dari 0.`
    }
    if (item.durationSeconds !== null && item.durationSeconds < 0) {
      return `Durasi pada urutan ke-${i + 1} tidak boleh negatif.`
    }
    if (item.restSeconds !== null && item.restSeconds < 0) {
      return `Waktu istirahat pada urutan ke-${i + 1} tidak boleh negatif.`
    }
    if (item.targetWeightKg !== null && item.targetWeightKg < 0) {
      return `Target beban pada urutan ke-${i + 1} tidak boleh negatif.`
    }
  }

  return null
}

function extensionForMime(mime: AllowedExerciseImageType): 'webp' | 'jpg' | 'png' {
  if (mime === 'image/webp') return 'webp'
  if (mime === 'image/jpeg') return 'jpg'
  return 'png'
}

export function isAllowedExerciseImageType(mime: string): mime is AllowedExerciseImageType {
  return (ALLOWED_EXERCISE_IMAGE_TYPES as readonly string[]).includes(mime)
}

export function validateExerciseImageFile(file: File): void {
  if (!isAllowedExerciseImageType(file.type)) {
    throw new Error('Format gambar belum didukung. Pilih file JPG, PNG, atau WebP.')
  }
  if (file.size <= 0) {
    throw new Error('File gambar kosong atau tidak dapat dibaca.')
  }
  if (file.size > MAX_RAW_EXERCISE_IMAGE_BYTES) {
    throw new Error('Ukuran gambar terlalu besar (maksimal 10 MB sebelum kompresi).')
  }
}

function loadHtmlImage(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('File gambar tidak dapat diproses oleh browser.'))
    img.src = objectUrl
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null)
      return
    }
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

export async function prepareExerciseImageUpload(file: File): Promise<PreparedExerciseImage> {
  validateExerciseImageFile(file)

  const originalMime = file.type as AllowedExerciseImageType

  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    if (file.size > MAX_UPLOAD_EXERCISE_IMAGE_BYTES) {
      throw new Error('Ukuran gambar melebihi batas maksimal 5 MB.')
    }
    return {
      blob: file,
      contentType: originalMime,
      extension: extensionForMime(originalMime)
    }
  }

  let objectUrl: string | null = null
  try {
    objectUrl = URL.createObjectURL(file)
    const image = await loadHtmlImage(objectUrl)
    const srcWidth = image.naturalWidth || image.width
    const srcHeight = image.naturalHeight || image.height

    if (srcWidth <= 0 || srcHeight <= 0) {
      throw new Error('Dimensi gambar tidak valid.')
    }

    const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(srcWidth, srcHeight))
    const targetWidth = Math.max(1, Math.round(srcWidth * scale))
    const targetHeight = Math.max(1, Math.round(srcHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      if (file.size > MAX_UPLOAD_EXERCISE_IMAGE_BYTES) {
        throw new Error('Ukuran gambar melebihi batas maksimal 5 MB.')
      }
      return {
        blob: file,
        contentType: originalMime,
        extension: extensionForMime(originalMime)
      }
    }

    ctx.drawImage(image, 0, 0, targetWidth, targetHeight)

    let encodedBlob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY)
    let encodedMime: AllowedExerciseImageType = 'image/webp'

    if (!encodedBlob || encodedBlob.type !== 'image/webp') {
      encodedBlob = await canvasToBlob(canvas, 'image/jpeg', WEBP_QUALITY)
      encodedMime = 'image/jpeg'
    }

    if (
      !encodedBlob ||
      (scale === 1 && file.size <= encodedBlob.size && file.size <= MAX_UPLOAD_EXERCISE_IMAGE_BYTES)
    ) {
      if (file.size > MAX_UPLOAD_EXERCISE_IMAGE_BYTES) {
        throw new Error('Ukuran gambar masih melebihi batas maksimal 5 MB setelah kompresi.')
      }
      return {
        blob: file,
        contentType: originalMime,
        extension: extensionForMime(originalMime)
      }
    }

    if (encodedBlob.size > MAX_UPLOAD_EXERCISE_IMAGE_BYTES) {
      throw new Error('Ukuran gambar masih melebihi batas maksimal 5 MB setelah kompresi.')
    }

    return {
      blob: encodedBlob,
      contentType: encodedMime,
      extension: extensionForMime(encodedMime)
    }
  } catch (err) {
    if (
      file.size <= MAX_UPLOAD_EXERCISE_IMAGE_BYTES &&
      !(err instanceof Error && /melebihi|Format/i.test(err.message))
    ) {
      return {
        blob: file,
        contentType: originalMime,
        extension: extensionForMime(originalMime)
      }
    }
    throw err instanceof Error ? err : new Error('Gagal memproses gambar gerakan.')
  } finally {
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl)
    }
  }
}
