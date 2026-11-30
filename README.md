# Family Apps

Aplikasi web privat berbentuk PWA untuk membantu pengelolaan aktivitas rumah tangga. Dibangun dengan Vue 3 (Composition API), TypeScript, Vite, Pinia, Vue Router, Bootstrap 5, dan Supabase.

## Gambaran Arsitektur

- Satu akun Supabase Auth menjadi pemilik satu keluarga (`families.owner_user_id` unik).
- Tabel `family_members` menyimpan profil anggota rumah tangga (bukan akun login terpisah).
- Seluruh data privat terikat ke `family_id` dan dilindungi oleh PostgreSQL Row Level Security (RLS) di Supabase.
- Browser hanya memakai Supabase Publishable Key melalui repository dan service layer.
- Perubahan skema database dikelola lewat file SQL berurutan di `supabase/migrations/` dan dijalankan manual melalui Supabase Dashboard SQL Editor tanpa ketergantungan pada Supabase CLI.

## Status Implementasi (Fase 2)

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

Modul Workout (`/#/workout`) saat ini masih berupa halaman penampung dan akan diimplementasikan pada fase berikutnya.

## Persiapan Database & Akun Pemilik di Supabase

1. Buka proyek Anda di Supabase Dashboard, lalu masuk ke menu **SQL Editor**.
2. Jalankan file migration secara berurutan satu kali per file melalui **SQL Editor**:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_hardening.sql` (verifikasi opsional: `supabase/verification/002_verify.sql`)
   - `supabase/migrations/003_recipes_module.sql` (verifikasi opsional: `supabase/verification/003_verify.sql`)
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

Pada tahap ini service worker hanya menyimpan cache untuk app shell (HTML, CSS, JS, font, dan ikon). Seluruh permintaan ke domain Supabase diatur `NetworkOnly` agar data keluarga yang bersifat privat tidak disimpan sembarangan di cache browser. Antrean tulis offline belum diaktifkan pada fase ini.
