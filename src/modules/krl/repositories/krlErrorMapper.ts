export function mapKrlError(
  err: { code?: string; message?: string } | null,
  fallback: string
): Error {
  if (!err) return new Error(fallback)
  if (err.code === '42P01' || err.code === '42883' || err.code === 'PGRST205') {
    return new Error(
      'Tabel rute tersimpan belum tersedia di database. Jalankan migration 011_krl_module.sql di Supabase SQL Editor.'
    )
  }
  if (err.code === '42501') {
    return new Error('Anda tidak memiliki izin untuk mengakses rute tersimpan keluarga ini.')
  }
  if (err.code === '23514') {
    return new Error('Data rute tersimpan belum memenuhi aturan validasi.')
  }
  if (err.code === '23503') {
    return new Error('Keluarga untuk rute tersimpan ini tidak ditemukan.')
  }
  if (err.code === '23505') {
    return new Error('Rute ini sudah tersimpan untuk keluarga Anda.')
  }
  return new Error(fallback)
}
