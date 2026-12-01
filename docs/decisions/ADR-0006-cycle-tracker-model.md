# ADR-0006: Model modul siklus haid

Status: Accepted (keputusan pemilik produk) · Implementasi: migration 008

## Konteks
Modul baru untuk mencatat siklus haid anggota keluarga. Kebutuhannya: mencatat rentang haid, mencatat gejala harian, dan menampilkan perkiraan haid/masa subur berikutnya tanpa mengklaim ketepatan medis. Data ini paling sensitif di aplikasi, jadi isolasi per keluarga dan per anggota harus tegas.

## Keputusan
1. **Pengaturan per anggota**: tabel `cycle_profiles` dengan `unique (family_id, member_id)`, berisi `cycle_length_days` (20-45) dan `period_length_days` (1-15). Nilai ini hanya menjadi titik awal saat riwayat belum cukup; setelah ada riwayat, rata-rata catatan yang dipakai.
2. **Rentang haid**: tabel `cycle_periods` menyimpan `started_on` wajib dan `ended_on` opsional. `ended_on` null berarti haid belum ditutup, bukan diisi otomatis, agar durasi nyata tidak dikarang. Unik per anggota per tanggal mulai.
3. **Catatan harian**: tabel `cycle_day_logs` unik per `(family_id, member_id, log_date)`, berisi `flow`, `pain_level` (0-10), `mood`, dan `notes`.
4. **Gejala relasional**: tabel `cycle_day_symptoms` (satu baris per gejala) dengan composite FK ke `cycle_day_logs`, bukan kolom JSON, agar bisa diagregasi dengan SQL.
5. **Penyimpanan atomik**: RPC `save_cycle_day_log(...)` (SECURITY INVOKER) melakukan upsert catatan harian dan mengganti baris gejala dalam satu transaksi, mengikuti ADR-0004.
6. **Perkiraan dihitung di klien**: fungsi murni di `cycleService.ts` menghitung rata-rata interval, perkiraan haid berikutnya, jendela subur (asumsi fase luteal 14 hari), dan tingkat keyakinan dari variasi interval. Tidak ada prediksi yang disimpan ke database agar hasil selalu konsisten dengan catatan terbaru.
7. Semua tabel mengikuti ADR-0001: `family_id`, composite FK ke `family_members`, RLS `is_family_owner(family_id)`, grant eksplisit, dan trigger `family_id` immutable.

## Konsekuensi
- (+) Data sensitif terisolasi per keluarga dan per anggota; riwayat gejala bisa diagregasi tanpa parsing JSON.
- (+) Perkiraan selalu dihitung ulang dari data nyata, sehingga menghapus satu catatan langsung memperbaiki hasil.
- (−) Perkiraan mengasumsikan siklus cukup teratur; UI wajib menampilkan rentang keyakinan dan peringatan saat variasi besar atau catatan sudah lama.
- (−) Perubahan zona waktu tidak memengaruhi tanggal kalender karena tanggal disimpan sebagai `date` dan dihitung dengan aritmetika UTC di klien.
