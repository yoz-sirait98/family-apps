# ADR-0007: Model catatan kesehatan keluarga

Status: Accepted (keputusan pemilik produk) · Implementasi: migration 009

## Konteks
Modul kesehatan perlu menampung riwayat yang berbeda bentuk: imunisasi (per dosis), obat (per periode), pengukuran tubuh (per tanggal), dan kunjungan dokter (per kejadian). Data ini sensitif dan harus terikat ke satu anggota keluarga. Mencampur semuanya dalam satu tabel JSON akan menyulitkan agregasi dan validasi.

## Keputusan
1. **Profil per anggota**: `health_profiles` dengan `unique (family_id, member_id)`, berisi golongan darah, alergi, kondisi/riwayat, dan catatan. Nilai teks bebas, bukan diagnosis resmi.
2. **Imunisasi per dosis**: `health_vaccinations` menyimpan `vaccine_name`, `dose_label`, `administered_on` (opsional), dan `next_due_on` (opsional). Constraint mewajibkan minimal satu tanggal terisi dan `next_due_on >= administered_on`. Satu baris mewakili satu dosis; dosis berikutnya dibuat sebagai baris baru agar riwayat tidak tertimpa.
3. **Obat per periode**: `health_medications` dengan `name`, `dose`, `frequency`, `purpose`, `started_on`, `ended_on`, dan `is_active`. Penghentian obat dilakukan dengan menandai `is_active = false` dan mengisi `ended_on`, bukan menghapus baris.
4. **Pengukuran per tanggal**: `health_measurements` dengan kolom opsional berat, tinggi, tekanan sistolik/diastolik, dan suhu. Constraint mewajibkan minimal satu angka terisi; rentang angka hanya menjaga salah ketik, bukan penilaian medis.
5. **Kunjungan per kejadian**: `health_visits` dengan tanggal, tempat, dokter, keluhan, hasil, dan `follow_up_on`. Constraint menjaga kontrol lanjutan tidak mendahului kunjungan.
6. **Pengingat dihitung di klien**: status "terlambat/segera/terjadwal" dihitung dari tanggal dan jam lokal pengguna, sehingga tidak perlu kolom status yang bisa basi. Pengingat memakai ambang 30 hari dan daftar "terdekat" 60 hari.
7. Semua tabel mengikuti ADR-0001: `family_id`, composite FK ke `family_members` dengan cascade, RLS `is_family_owner(family_id)`, grant eksplisit, dan trigger `family_id` immutable.

## Konsekuensi
- (+) Bentuk data sesuai pertanyaan nyata ("kapan imunisasi berikutnya?", "obat apa yang masih diminum?"), sehingga query dan UI sederhana.
- (+) Penghentian obat dan penambahan dosis baru menyimpan riwayat, bukan menimpa.
- (−) Pengguna harus menambah baris baru untuk dosis berikutnya; UI menampilkan jadwal per baris, bukan satu jadwal vaksin gabungan.
- (−) Modul tidak menyimpan hasil laboratorium atau dokumen medis; itu akan menjadi modul terpisah bila dibutuhkan.
