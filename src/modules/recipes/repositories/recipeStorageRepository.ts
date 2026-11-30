import { getSupabase } from '@/lib/supabase'
import { mapRecipeRepositoryError } from './recipeErrorMapper'

export const RECIPE_IMAGES_BUCKET = 'recipe-images'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface PreparedRecipeImage {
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

export function buildRecipeCoverPath(
  familyId: string,
  recipeId: string,
  extension: 'webp' | 'jpg' | 'png'
): string {
  if (!UUID_PATTERN.test(familyId) || !UUID_PATTERN.test(recipeId)) {
    throw new Error('Identitas keluarga atau resep tidak valid untuk penyimpanan foto.')
  }
  return `${familyId}/${recipeId}/${generateFileId()}.${extension}`
}

export const recipeStorageRepository = {
  async uploadRecipeCover(
    familyId: string,
    recipeId: string,
    prepared: PreparedRecipeImage
  ): Promise<string> {
    const objectPath = buildRecipeCoverPath(familyId, recipeId, prepared.extension)

    try {
      const { error } = await getSupabase()
        .storage.from(RECIPE_IMAGES_BUCKET)
        .upload(objectPath, prepared.blob, {
          contentType: prepared.contentType,
          upsert: false,
          cacheControl: '3600'
        })

      if (error) {
        throw mapRecipeRepositoryError(error, 'Gagal mengunggah foto resep.')
      }

      return objectPath
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Bucket penyimpanan')) {
        throw err
      }
      throw mapRecipeRepositoryError(err, 'Gagal mengunggah foto resep.')
    }
  },

  async removeObjects(paths: string[]): Promise<void> {
    const cleanPaths = paths.map((p) => p.trim()).filter((p) => p.length > 0 && !p.includes('..'))
    if (cleanPaths.length === 0) return

    const { error } = await getSupabase().storage.from(RECIPE_IMAGES_BUCKET).remove(cleanPaths)
    if (error) {
      throw mapRecipeRepositoryError(error, 'Gagal menghapus foto lama dari penyimpanan.')
    }
  },

  async createSignedUrls(paths: string[], expiresInSeconds = 3600): Promise<Map<string, string>> {
    const uniquePaths = Array.from(
      new Set(paths.map((p) => p.trim()).filter((p) => p.length > 0 && !p.includes('..')))
    )
    const result = new Map<string, string>()
    if (uniquePaths.length === 0) return result

    const { data, error } = await getSupabase()
      .storage.from(RECIPE_IMAGES_BUCKET)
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
