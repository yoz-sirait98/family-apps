import { getSupabase } from '@/lib/supabase'
import { mapWorkoutRepositoryError } from './workoutErrorMapper'

export const EXERCISE_MEDIA_BUCKET = 'exercise-media'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface PreparedExerciseImage {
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

export function buildExerciseMediaPath(
  familyId: string,
  exerciseId: string,
  extension: 'webp' | 'jpg' | 'png'
): string {
  if (!UUID_PATTERN.test(familyId) || !UUID_PATTERN.test(exerciseId)) {
    throw new Error('Identitas keluarga atau gerakan tidak valid untuk penyimpanan gambar.')
  }
  return `${familyId}/${exerciseId}/${generateFileId()}.${extension}`
}

export const exerciseStorageRepository = {
  async uploadExerciseMedia(
    familyId: string,
    exerciseId: string,
    prepared: PreparedExerciseImage
  ): Promise<string> {
    const objectPath = buildExerciseMediaPath(familyId, exerciseId, prepared.extension)

    try {
      const { error } = await getSupabase()
        .storage.from(EXERCISE_MEDIA_BUCKET)
        .upload(objectPath, prepared.blob, {
          contentType: prepared.contentType,
          upsert: false,
          cacheControl: '3600'
        })

      if (error) {
        throw mapWorkoutRepositoryError(error, 'Gagal mengunggah gambar gerakan.')
      }

      return objectPath
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Bucket penyimpanan')) {
        throw err
      }
      throw mapWorkoutRepositoryError(err, 'Gagal mengunggah gambar gerakan.')
    }
  },

  async removeObjects(paths: string[]): Promise<void> {
    const cleanPaths = paths.map((p) => p.trim()).filter((p) => p.length > 0 && !p.includes('..'))
    if (cleanPaths.length === 0) return

    const { error } = await getSupabase().storage.from(EXERCISE_MEDIA_BUCKET).remove(cleanPaths)
    if (error) {
      throw mapWorkoutRepositoryError(error, 'Gagal menghapus gambar lama dari penyimpanan.')
    }
  },

  async createSignedUrls(paths: string[], expiresInSeconds = 3600): Promise<Map<string, string>> {
    const uniquePaths = Array.from(
      new Set(paths.map((p) => p.trim()).filter((p) => p.length > 0 && !p.includes('..')))
    )
    const result = new Map<string, string>()
    if (uniquePaths.length === 0) return result

    const { data, error } = await getSupabase()
      .storage.from(EXERCISE_MEDIA_BUCKET)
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
