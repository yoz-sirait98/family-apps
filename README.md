# Family Apps

Aplikasi web privat berbentuk PWA untuk membantu pengelolaan aktivitas rumah tangga. Dibangun dengan Vue 3 (Composition API), TypeScript, Vite, Pinia, Vue Router, Bootstrap 5, dan Supabase.

## Gambaran Arsitektur

- Satu akun Supabase Auth menjadi pemilik satu keluarga (`families.owner_user_id` unik).
- Tabel `family_members` menyimpan profil anggota rumah tangga (bukan akun login terpisah).
- Seluruh data privat terikat ke `family_id` dan dilindungi oleh PostgreSQL Row Level Security (RLS) di Supabase.
- Browser hanya memakai Supabase Publishable Key melalui repository dan service layer.
- Perubahan skema database dikelola lewat file SQL berurutan di `supabase/migrations/` dan dijalankan manual melalui Supabase Dashboard SQL Editor tanpa ketergantungan pada Supabase CLI.

## Status Implementasi

Fitur yang sudah aktif pada tahap ini:
- Autentikasi pemilik menggunakan email dan kata sandi dengan alur PKCE (`/#/login`).
- Penyiapan awal profil keluarga beserta anggota pertama saat pertama kali masuk (`/#/setup`).
- Halaman Pengaturan (`/#/settings`) untuk mengubah nama keluarga, zona waktu, mengelola anggota keluarga aktif maupun nonaktif (arsip lunak agar riwayat tetap utuh), dan keluar sesi.
- Perlindungan rute otomatis berbasis status sesi dan keberadaan data keluarga.
- Modul Resep (`/#/recipes`):
  - Ringkasan koleksi, pencarian (nama resep, deskripsi, bahan, asal resep), filter kategori dan favorit, filter tingkat kesulitan, serta pengurutan.
  - Pengelolaan kategori resep per keluarga (tambah, ubah nama, hapus aman).
  - Pembuatan, perubahan, tampilan detail memasak (centang bahan dan langkah), penanda favorit, serta penghapusan resep (`/#/recipes/new`, `/#/recipes/:id`, `/#/recipes/:id/edit`) dengan penyimpanan atomik bahan dan langkah berurutan melalui RPC `save_recipe`.
  - Unggah, kompresi sisi klien, pratinjau, penggantian, dan penghapusan foto sampul resep pada bucket privat Supabase Storage `recipe-images` menggunakan signed URL berumur pendek.
- Modul Workout (`/#/workout`): dasbor, pustaka gerakan dengan kategori dan media, serta program latihan berisi urutan gerakan dengan target set, repetisi, durasi, dan beban; penyimpanan program atomik melalui RPC `save_workout_plan`.
- Modul Siklus Haid (`/#/cycle`) untuk anggota keluarga yang dipilih:
  - Ringkasan hari siklus, fase (haid, folikuler, masa subur, luteal), perkiraan haid berikutnya beserta rentang keyakinan, dan statistik panjang siklus dari riwayat nyata.
  - Kalender bulanan yang membedakan hari haid tercatat, perkiraan haid, masa subur, perkiraan ovulasi, dan hari dengan catatan gejala; pencatatan mulai/selesai haid serta gejala harian (aliran, nyeri 0-10, suasana hati, 11 jenis gejala, catatan).
  - Riwayat haid dengan ubah/hapus, grafik panjang siklus, dan frekuensi gejala; pengaturan panjang siklus serta durasi haid per anggota.
  - Penyimpanan catatan harian beserta gejalanya secara atomik melalui RPC `save_cycle_day_log` pada migration 008.
- Modul Kesehatan (`/#/health`, dibuka dari kartu Beranda) untuk anggota keluarga yang dipilih:
  - Ringkasan profil (golongan darah, alergi, kondisi), pengingat jadwal yang terlambat atau mendekati, obat yang sedang diminum, pengukuran terakhir, dan kunjungan terakhir.
  - Imunisasi per dosis dengan tanggal pemberian dan jadwal berikutnya; status dihitung dari tanggal, bukan disimpan.
  - Obat dengan dosis, frekuensi, periode, dan tombol "Hentikan" yang menyimpan riwayat alih-alih menghapus.
  - Pengukuran berat, tinggi, tekanan darah, dan suhu; kunjungan dokter dengan hasil dan kontrol lanjutan.
  - Semua catatan terikat ke anggota dan keluarga, dengan RLS pada migration 009.
- Modul Daftar Belanja (`/#/shopping`, dibuka dari kartu Beranda dan pintasan tab Dapur):
  - Pengelolaan multi-daftar belanja per toko atau waktu (misalnya pasar mingguan, supermarket, apotek) dengan status aktif dan riwayat selesai.
  - Checklist ramah satu tangan yang dikelompokkan per kategori lorong, input satuan maupun tempel banyak baris sekaligus, penugasan anggota keluarga, serta perkiraan harga opsional dalam Rupiah bulat.
  - Integrasi dua arah dengan Resep (mengirim bahan yang belum ada di stok kulkas ke daftar belanja) dan Kulkas & Stok (memindahkan bahan pangan yang sudah dibeli secara atomik dan idempoten melalui RPC `restock_shopping_items_to_pantry` pada migration 010).
- Modul Kereta KRL (`/#/krl`, dibuka dari kartu Beranda):
  - Pencarian keberangkatan Commuter Line Jabodetabek dari stasiun asal ke tujuan untuk tanggal dan jam mulai tertentu, berisi perjalanan langsung maupun 1 transit dengan jeda minimal 5 menit beserta tautan rute tiap rangkaian.
  - Halaman jalur (`/#/krl/line/:routeId`) menampilkan urutan stasiun rute utama dan variasi pola perjalanan; halaman rangkaian (`/#/krl/trip/:tripId`) menampilkan urutan perhentian beserta jamnya.
  - Rute tersimpan per keluarga pada tabel `krl_favorite_routes` (migration 011) lengkap dengan perkiraan keberangkatan berikutnya. Data jadwal dibundel dari GTFS Open-KRL v0.1.0 (lisensi CC BY 4.0, atribusi di `src/modules/krl/data/NOTICE.md`) untuk hari kerja Senin–Jumat, dan perhitungannya tetap dapat dipakai offline.

## Persiapan Database & Akun Pemilik di Supabase

1. Buka proyek Anda di Supabase Dashboard, lalu masuk ke menu **SQL Editor**.
2. Jalankan file migration secara berurutan satu kali per file melalui **SQL Editor**:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_hardening.sql` (verifikasi opsional: `supabase/verification/002_verify.sql`)
   - `supabase/migrations/003_recipes_module.sql` (verifikasi opsional: `supabase/verification/003_verify.sql`)
   - `supabase/migrations/004_authenticated_table_grants.sql`
   - `supabase/migrations/005_ai_foundation.sql` (verifikasi opsional: `supabase/verification/005_verify.sql`)
   - `supabase/migrations/006_pantry_module.sql` (verifikasi opsional: `supabase/verification/006_verify.sql`)
   - `supabase/migrations/007_workout_module.sql` (verifikasi opsional: `supabase/verification/007_verify.sql`)
   - `supabase/migrations/008_cycle_module.sql` (verifikasi opsional: `supabase/verification/008_verify.sql`)
   - `supabase/migrations/009_health_module.sql` (verifikasi opsional: `supabase/verification/009_verify.sql`)
   - `supabase/migrations/010_shopping_module.sql` (verifikasi opsional: `supabase/verification/010_verify.sql`)
   - `supabase/migrations/011_krl_module.sql` (verifikasi opsional: `supabase/verification/011_verify.sql`)
3. Buka menu **Authentication > Users**, lalu klik **Add user > Create new user** untuk membuat satu akun pemilik (isi email, kata sandi, dan centang **Auto Confirm User**).
4. Buka menu **Authentication > Sign In / Providers** (atau **User Signups**), lalu matikan opsi **Allow new users to sign up** (`off`) agar pendaftaran publik tertutup.

## Konfigurasi Lokal

Salin `.env.example` menjadi `.env.local`:

```bash
npm install
cp .env.example .env.local
```

Isi `.env.local` dengan nilai dari Supabase Dashboard (**Project Settings > API**):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME
VITE_BASE_PATH=/
```

## Perintah Pengembangan

- `npm run dev` : menjalankan server pengembangan Vite.
- `npm run check` : menjalankan pemeriksaan tipe (`vue-tsc`), linter (`eslint`), dan pengujian unit (`vitest`).
- `npm run build` : memeriksa tipe TypeScript lalu membangun bundel produksi di folder `dist/`.
- `npm run preview` : meninjau hasil build produksi secara lokal.

## Keamanan Kunci & Data

- Gunakan hanya **Publishable Key** (`sb_publishable_...` atau anon public key) pada `.env.local` maupun variabel GitHub Actions.
- Jangan pernah menaruh `service_role` key atau secret backend di kode sumber, `.env`, variabel build frontend, atau repositori.
- Keamanan data ditegakkan di sisi database melalui RLS dan kebijakan kepemilikan keluarga.

## Deploy ke GitHub Pages

Workflow `.github/workflows/deploy.yml` menjalankan pemeriksaan tipe, lint, unit test, build, lalu mengunggah `dist/` ke GitHub Pages setiap kali ada push ke branch `main`.

1. Di repositori GitHub, buka **Settings > Pages > Build and deployment**, lalu pilih **Source: GitHub Actions**.
2. Buka **Settings > Secrets and variables > Actions > Variables**, lalu tambahkan repository variables berikut:
   - `VITE_SUPABASE_URL` : URL proyek Supabase Anda.
   - `VITE_SUPABASE_PUBLISHABLE_KEY` : Publishable key Supabase Anda.
   - `VITE_BASE_PATH` : opsional. Isi `/nama-repositori/` untuk project site, atau `/` untuk custom domain maupun root site. Jika dikosongkan, workflow otomatis memakai `/<nama-repositori>/`.

## Perilaku Offline PWA

Pada tahap ini service worker hanya menyimpan cache untuk app shell (HTML, CSS, JS, font, dan ikon), termasuk berkas data jadwal KRL yang memang publik, sehingga pencarian jadwal KRL tetap berjalan offline. Seluruh permintaan ke domain Supabase diatur `NetworkOnly` agar data keluarga yang bersifat privat tidak disimpan sembarangan di cache browser, jadi rute KRL tersimpan tetap memerlukan koneksi ke Supabase. Antrean tulis offline belum diaktifkan pada fase ini.
