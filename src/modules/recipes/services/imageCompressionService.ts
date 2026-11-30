import type { PreparedRecipeImage } from '@/modules/recipes/repositories/recipeStorageRepository'

export const ALLOWED_RECIPE_IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const
export type AllowedRecipeImageType = (typeof ALLOWED_RECIPE_IMAGE_TYPES)[number]

export const MAX_RAW_RECIPE_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_UPLOAD_RECIPE_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_DIMENSION_PX = 1600
const WEBP_QUALITY = 0.82

function extensionForMime(mime: AllowedRecipeImageType): 'webp' | 'jpg' | 'png' {
  if (mime === 'image/webp') return 'webp'
  if (mime === 'image/jpeg') return 'jpg'
  return 'png'
}

export function isAllowedRecipeImageType(mime: string): mime is AllowedRecipeImageType {
  return (ALLOWED_RECIPE_IMAGE_TYPES as readonly string[]).includes(mime)
}

export function validateRecipeImageFile(file: File): void {
  if (!isAllowedRecipeImageType(file.type)) {
    throw new Error('Format foto belum didukung. Pilih foto berformat JPG, PNG, atau WebP.')
  }

  if (file.size <= 0) {
    throw new Error('File foto kosong atau tidak dapat dibaca.')
  }

  if (file.size > MAX_RAW_RECIPE_IMAGE_BYTES) {
    throw new Error('Ukuran foto terlalu besar (maksimal 10 MB sebelum kompresi).')
  }
}

function loadHtmlImage(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('File foto tidak dapat diproses oleh browser.'))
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

export async function prepareRecipeImageUpload(file: File): Promise<PreparedRecipeImage> {
  validateRecipeImageFile(file)

  const originalMime = file.type as AllowedRecipeImageType

  // Lingkungan non-visual (mis. unit test jsdom) langsung memakai file asli bila ukurannya memenuhi batas bucket.
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    if (file.size > MAX_UPLOAD_RECIPE_IMAGE_BYTES) {
      throw new Error('Ukuran foto melebihi batas maksimal 5 MB.')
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
      throw new Error('Dimensi foto tidak valid.')
    }

    const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(srcWidth, srcHeight))
    const targetWidth = Math.max(1, Math.round(srcWidth * scale))
    const targetHeight = Math.max(1, Math.round(srcHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      if (file.size > MAX_UPLOAD_RECIPE_IMAGE_BYTES) {
        throw new Error('Ukuran foto melebihi batas maksimal 5 MB.')
      }
      return {
        blob: file,
        contentType: originalMime,
        extension: extensionForMime(originalMime)
      }
    }

    ctx.drawImage(image, 0, 0, targetWidth, targetHeight)

    let encodedBlob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY)
    let encodedMime: AllowedRecipeImageType = 'image/webp'

    if (!encodedBlob || encodedBlob.type !== 'image/webp') {
      encodedBlob = await canvasToBlob(canvas, 'image/jpeg', WEBP_QUALITY)
      encodedMime = 'image/jpeg'
    }

    // Jika file asli sudah kecil, tidak diperkecil dimensinya, dan hasil encode justru lebih besar, pertahankan aslinya.
    if (
      !encodedBlob ||
      (scale === 1 && file.size <= encodedBlob.size && file.size <= MAX_UPLOAD_RECIPE_IMAGE_BYTES)
    ) {
      if (file.size > MAX_UPLOAD_RECIPE_IMAGE_BYTES) {
        throw new Error('Ukuran foto masih melebihi batas maksimal 5 MB setelah kompresi.')
      }
      return {
        blob: file,
        contentType: originalMime,
        extension: extensionForMime(originalMime)
      }
    }

    if (encodedBlob.size > MAX_UPLOAD_RECIPE_IMAGE_BYTES) {
      throw new Error('Ukuran foto masih melebihi batas maksimal 5 MB setelah kompresi.')
    }

    return {
      blob: encodedBlob,
      contentType: encodedMime,
      extension: extensionForMime(encodedMime)
    }
  } catch (err) {
    if (file.size <= MAX_UPLOAD_RECIPE_IMAGE_BYTES && !(err instanceof Error && /melebihi|Format/i.test(err.message))) {
      return {
        blob: file,
        contentType: originalMime,
        extension: extensionForMime(originalMime)
      }
    }
    throw err instanceof Error ? err : new Error('Gagal memproses foto resep.')
  } finally {
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl)
    }
  }
}
