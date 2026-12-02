export function mapShoppingError(
  err: { code?: string; message?: string } | null,
  fallback: string
): Error {
  if (!err) return new Error(fallback)
  if (err.code === '42P01' || err.code === '42883') {
    return new Error(
      'Tabel daftar belanja belum tersedia di database. Jalankan migration 010_shopping_module.sql di Supabase SQL Editor.'
    )
  }
  if (err.code === '42501') {
    return new Error('Anda tidak memiliki izin untuk mengakses daftar belanja keluarga ini.')
  }
  if (err.code === 'P0002') {
    return new Error('Daftar belanja tidak ditemukan atau sudah dihapus.')
  }
  if (err.code === '23503') {
    return new Error('Data rujukan anggota keluarga atau daftar belanja tidak ditemukan.')
  }
  if (err.code === '23514') {
    return new Error('Data barang atau daftar belanja belum memenuhi aturan validasi.')
  }
  return new Error(fallback)
}
