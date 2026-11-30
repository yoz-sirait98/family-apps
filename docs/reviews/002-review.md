# Review Migration 002 dan Fondasi Fase 0+1

Tanggal: 2026-11-30
Cakupan: `supabase/migrations/002_hardening.sql`, `supabase/rollbacks/002_rollback.sql`, `supabase/verification/002_verify.sql`, ADR-0001..0005, serta kode Fase 0 dan Fase 1.

## Verdict Migration 002

**APPROVE** (setelah perbaikan temuan Critical #1 di bawah).
Migration belum dijalankan di Supabase produksi dan menunggu persetujuan pemilik produk untuk dieksekusi manual lewat Supabase Dashboard SQL Editor.

## Temuan SQL & Database

1. **[Critical - SUDAH DIPERBAIKI]** `supabase/migrations/002_hardening.sql:328-330`
   - Masalah: tiga ekspresi check constraint `workout_sessions` ditulis dengan tanda petik ganda (`"status <> 'completed'..."`). Di PostgreSQL, tanda petik ganda dibaca sebagai nama kolom (identifier), sehingga eksekusi SQL akan gagal dengan `column does not exist`.
   - Perbaikan: diganti menjadi string literal bertanda petik tunggal dengan escaping (`'status <> ''completed'' or completed_at is not null'`, dst.).
2. **[Low - Dicatat]** `supabase/migrations/002_hardening.sql:28-31, 182`
   - `workout_plan_items.exercise_id` diubah dari `RESTRICT` menjadi `NO ACTION` agar `ON DELETE CASCADE` dari `families`/`workout_plans` tidak gagal karena urutan eksekusi. Penghapusan `exercise` yang masih dipakai tetap ditolak (kode error `23503`).
3. **[Low - Dicatat]** `supabase/migrations/002_hardening.sql:397-398`
   - `ALTER DEFAULT PRIVILEGES ... REVOKE ... FROM anon` berlaku untuk role yang menjalankan SQL Editor (`postgres`), mencegah tabel baru pada migration `003`/`004` terbuka otomatis ke `anon`.
4. **[Info - Terverifikasi aman]**
   - Trigger `BEFORE INSERT` (`set_child_family_id`) memakai `SECURITY INVOKER` dan `set search_path = ''`, sehingga berjalan sebelum RLS `WITH CHECK` dan hanya melihat induk milik owner yang sama.
   - `ON DELETE SET NULL (kolom)` (PG 15+) menjaga `family_id` tetap `NOT NULL` saat kategori/plan/member/exercise dihapus.
   - `families` kini tidak bisa dihapus dari klien (`REVOKE DELETE`, tanpa policy `DELETE`).
   - `handle_new_family()` membuat baris `app_settings` otomatis dengan `ON CONFLICT DO NOTHING` (`SECURITY DEFINER`, `set search_path = ''`).

## Review QA Fase 0 + Fase 1

- **Type-check (`vue-tsc -b`):** lulus, 0 error.
- **Lint (`eslint .`):** lulus, 0 error, 0 warning.
- **Unit test (`vitest run`):** 6 file, 25 test lulus (`supabase`, `authService`, `auth` store, `householdRepository`, `household` store, router `guard`).
- **Build (`vite build` + PWA):** lulus, code-splitting per halaman aktif, `NetworkOnly` untuk `*.supabase.co/*`.
- **Keamanan & Kompatibilitas:**
  - Tidak ada `service_role` key atau secret di frontend/CI.
  - Guard router memvalidasi `?redirect=` (menolak `//evil.example`, `https://`, dan backslash) dan tidak salah mengarahkan ke `/setup` bila terjadi error jaringan.
  - `householdRepository.createFamily` tetap aman baik sebelum maupun sesudah migration `002` dijalankan (melakukan `upsert` `app_settings` dengan `ignoreDuplicates: true`).
  - Tidak ada karakter em dash (`—`) di teks UI atau `README.md`.
- **Belum diverifikasi:**
  - `npm audit` (diblokir policy jaringan 403 di lingkungan sandbox; perlu dijalankan manual di mesin lokal).
  - Eksekusi nyata `002_hardening.sql` di Supabase PostgreSQL (menunggu eksekusi manual pemilik produk di SQL Editor).
  - Uji visual browser langsung di viewport 320px hingga desktop dengan akun Supabase nyata.
