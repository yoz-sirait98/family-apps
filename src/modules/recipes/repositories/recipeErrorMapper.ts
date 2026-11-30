export interface SupabaseLikeError {
  code?: string
  message?: string
  statusCode?: string | number
}

function isNetworkFailure(message: string): boolean {
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(message)
}

export function mapRecipeRepositoryError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error && /belum dikonfigurasi/i.test(error.message)) {
    return new Error('Layanan database belum dikonfigurasi. Periksa pengaturan environment aplikasi.')
  }

  const candidate = error as SupabaseLikeError | null
  const code = typeof candidate?.code === 'string' ? candidate.code : ''
  const rawMessage = typeof candidate?.message === 'string' ? candidate.message : ''

  if (isNetworkFailure(rawMessage)) {
    return new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.')
  }

  if (code === '42883' || code === 'PGRST202' || /save_recipe/i.test(rawMessage)) {
    return new Error(
      'Fungsi penyimpanan resep belum tersedia di database. Jalankan migration 003_recipes_module.sql di Supabase SQL Editor.'
    )
  }

  if (/bucket not found/i.test(rawMessage)) {
    return new Error(
      'Bucket penyimpanan foto resep belum tersedia. Jalankan migration 003_recipes_module.sql di Supabase SQL Editor.'
    )
  }

  if (/payload too large|entity too large|exceeded the maximum allowed size/i.test(rawMessage)) {
    return new Error('Ukuran foto melebihi batas maksimal 5 MB. Pilih foto yang lebih kecil.')
  }

  if (/mime type.*not supported|invalid mime type/i.test(rawMessage)) {
    return new Error('Format foto belum didukung. Gunakan file JPG, PNG, atau WebP.')
  }

  if (code === '23505') {
    return new Error('Nama tersebut sudah dipakai. Gunakan nama lain yang berbeda.')
  }

  if (code === '42501' || code === 'PGRST301') {
    return new Error('Sesi Anda tidak memiliki izin atau telah berakhir. Silakan masuk kembali.')
  }

  if (code === 'P0002' || code === 'PGRST116') {
    return new Error('Resep tidak ditemukan atau sudah dihapus.')
  }

  if (code === '23503') {
    return new Error('Data acuan kategori atau keluarga tidak ditemukan. Muat ulang halaman lalu coba lagi.')
  }

  if (code === '23514' || code === '22023' || code === '22P02' || code === '22003') {
    if (/wajib diisi|minimal 1|tidak valid/i.test(rawMessage)) {
      return new Error(rawMessage)
    }
    return new Error('Data resep belum sesuai format yang diminta. Periksa kembali isian formulir.')
  }

  return new Error(fallbackMessage)
}

export async function runRecipeQuery<T>(
  operation: () => PromiseLike<{ data: T; error: SupabaseLikeError | null }>,
  fallbackMessage: string
): Promise<{ data: T; error: SupabaseLikeError | null }> {
  try {
    return await operation()
  } catch (err) {
    throw mapRecipeRepositoryError(err, fallbackMessage)
  }
}
