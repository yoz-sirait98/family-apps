# Review Migration 003 dan Implementasi Fase 2 (Modul Resep)

Tanggal: 2026-11-30
Cakupan: `supabase/migrations/003_recipes_module.sql`, `supabase/rollbacks/003_rollback.sql`, `supabase/verification/003_verify.sql`, ADR-0001/0003/0004, serta kode `src/modules/recipes/**` dan rute router.

## Verdict Migration 003

**APPLIED** (sudah dieksekusi di Supabase SQL Editor setelah perbaikan sintaks `pg_catalog.strpos(...)` menggantikan konstruksi keyword `position(... in ...)` yang tidak boleh diberi prefix skema `pg_catalog.`).

## Temuan & Verifikasi SQL (`003_recipes_module.sql`)

1. **Prasyarat berurutan:** Memeriksa keberadaan versi `001` dan `002` di `public.schema_migrations` sebelum menjalankan perubahan apa pun.
2. **Keamanan Storage (`recipe-images`):**
   - Bucket dibuat dengan `public = false`, batas ukuran `5242880` byte (5 MB), dan allowlist MIME `image/webp`, `image/jpeg`, `image/png`.
   - Tidak ada policy untuk role `anon`. Empat policy `SELECT/INSERT/UPDATE/DELETE` pada `storage.objects` dibatasi hanya untuk role `authenticated`, `bucket_id = 'recipe-images'`, dan lolos `public.can_access_family_storage(name)`.
   - `public.can_access_family_storage(text)` memvalidasi pola `{uuid_family}/{subpath}`, menolak `NULL`, traversal `..`, `\`, dan `//` sebelum melakukan cast ke `uuid`, sehingga input buruk mengembalikan `false` tanpa error cast `22P02`.
3. **Integritas path media di tabel relasional:**
   - Constraint `recipes_cover_image_family_path` dan `recipe_steps_image_family_path` memastikan path gambar di database selalu diawali `{family_id}/...` dan bebas traversal.
4. **Penyimpanan atomik `public.save_recipe(...)` (`ADR-0004`):**
   - Berjalan sebagai `SECURITY INVOKER` dengan `set search_path = ''`, sehingga RLS dan composite FK dari migration `002` tetap dievaluasi penuh atas nama user pemanggil.
   - Memvalidasi kepemilikan `p_family_id`, judul tidak kosong, nilai `difficulty`, batas jumlah bahan (1..150) dan langkah (1..100), serta kesesuaian path foto dengan keluarga pemanggil.
   - Mode update tidak mengubah `family_id` (sesuai trigger immutability `002`), menghapus bahan serta langkah lama milik resep tersebut, lalu menyisipkan ulang secara berurutan dalam satu transaksi database.
   - Hak `EXECUTE` dicabut dari `public` dan `anon`, hanya diberikan ke `authenticated`.

## Review QA Fase 2 (Modul Resep)

- **Type-check (`vue-tsc -b`):** lulus, 0 error.
- **Lint (`eslint .`):** lulus, 0 error, 0 warning.
- **Unit & Integration test (`vitest run`):** lulus seluruh test suite termasuk repository, service, store, komponen `RecipeForm`, dan alur interaktif penuh Modul Resep.
- **Build (`vite build` + PWA):** lulus, code-splitting per halaman resep aktif, `NetworkOnly` pada `*.supabase.co/*` memastikan signed URL foto privat tidak disimpan di cache service worker.
- **Keamanan & Arsitektur:**
  - Tidak ada pemanggilan `supabase` langsung dari komponen `.vue`; seluruh akses database dan Storage melewati `recipeRepository`, `recipeCategoryRepository`, `recipeStorageRepository`, dan `recipeService`.
  - Saat pengguna keluar sesi atau profil keluarga direset, `useRecipesStore` otomatis membersihkan koleksi dan signed URL dari memori.
  - Tidak ada karakter em dash di seluruh teks UI, kode baru, maupun dokumentasi yang diperbarui.

## Belum Diverifikasi Secara Langsung di Lingkungan Sandbox

- Eksekusi langsung `003_recipes_module.sql` pada instance Supabase produksi (menunggu eksekusi manual di Supabase Dashboard SQL Editor).
- Pengujian unggah foto nyata dengan kompresi `<canvas>` di browser terhadap bucket Supabase `recipe-images` setelah migration `003` dijalankan.
