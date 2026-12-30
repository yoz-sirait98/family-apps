import { getSupabase } from '@/lib/supabase'

export const MAKEUP_IMAGES_BUCKET = 'makeup-images'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface PreparedMakeupImage {
  blob: Blob
  contentType: 'image/webp' | 'image/jpeg' | 'image/png'
  extension: 'webp' | 'jpg' | 'png'
}

function generateFileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function buildMakeupPhotoPath(
  familyId: string,
  itemId: string,
  extension: 'webp' | 'jpg' | 'png'
): string {
  if (!UUID_PATTERN.test(familyId) || !UUID_PATTERN.test(itemId)) {
    throw new Error('Identitas keluarga atau produk tidak valid untuk penyimpanan foto.')
  }
  return `${familyId}/${itemId}/${generateFileId()}.${extension}`
}

function mapStorageError(err: unknown, fallback: string): Error {
  if (err && typeof err === 'object') {
    const obj = err as { message?: string; statusCode?: string | number }
    const msg = obj.message ?? ''
    if (/bucket not found/i.test(msg)) {
      return new Error(
        'Bucket penyimpanan foto makeup belum tersedia. Jalankan migration 012_makeup_module.sql terlebih dahulu.'
      )
    }
    if (/row-level security|unauthorized|permission/i.test(msg)) {
      return new Error('Anda tidak memiliki izin mengakses foto produk makeup keluarga ini.')
    }
  }
  return new Error(fallback)
}

export const makeupStorageRepository = {
  async uploadMakeupPhoto(
    familyId: string,
    itemId: string,
    prepared: PreparedMakeupImage
  ): Promise<string> {
    const objectPath = buildMakeupPhotoPath(familyId, itemId, prepared.extension)
    const { error } = await getSupabase()
      .storage.from(MAKEUP_IMAGES_BUCKET)
      .upload(objectPath, prepared.blob, {
        contentType: prepared.contentType,
        upsert: false,
        cacheControl: '3600'
      })

    if (error) {
      throw mapStorageError(error, 'Gagal mengunggah foto produk makeup.')
    }

    return objectPath
  },

  async removeObjects(paths: string[]): Promise<void> {
    const cleanPaths = paths.map((p) => p.trim()).filter((p) => p.length > 0 && !p.includes('..'))
    if (cleanPaths.length === 0) return

    const { error } = await getSupabase().storage.from(MAKEUP_IMAGES_BUCKET).remove(cleanPaths)
    if (error) {
      throw mapStorageError(error, 'Gagal menghapus foto lama dari penyimpanan.')
    }
  },

  async createSignedUrls(paths: string[], expiresInSeconds = 3600): Promise<Map<string, string>> {
    const uniquePaths = Array.from(
      new Set(paths.map((p) => p.trim()).filter((p) => p.length > 0 && !p.includes('..')))
    )
    const result = new Map<string, string>()
    if (uniquePaths.length === 0) return result

    const { data, error } = await getSupabase()
      .storage.from(MAKEUP_IMAGES_BUCKET)
      .createSignedUrls(uniquePaths, expiresInSeconds)

    if (error || !data) {
      return result
    }

    for (const item of data) {
      if (item.path && item.signedUrl && !item.error) {
        result.set(item.path, item.signedUrl)
      }
    }

    return result
  }
}
