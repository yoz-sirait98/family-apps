# ADR-0001: family_id di tabel anak + composite FK

Status: Accepted (keputusan pemilik produk) · Implementasi: migration 002 (APPLIED)

## Konteks
Migration 001 hanya memakai FK ke `id`. RLS `with check` hanya memeriksa `family_id` pada baris yang ditulis, bukan baris yang dirujuk, sehingga `recipes.category_id`, `workout_plan_items.exercise_id`, `workout_sessions.member_id`, dst. bisa menunjuk data family lain. Tabel anak (ingredients, steps, plan items, session items) tidak punya `family_id`, sehingga RLS memakai subquery ke induk. Audit D1, D11.

## Keputusan
1. Tambah `family_id uuid not null` ke `recipe_ingredients`, `recipe_steps`, `workout_plan_items`, `workout_session_items`. Diisi trigger BEFORE INSERT dari induk; ditolak bila tidak cocok.
2. Tabel induk mendapat `unique (family_id, id)`. FK diganti composite `(family_id, x_id) -> induk(family_id, id)`. Semantik `on delete` dipertahankan; `set null` memakai `on delete set null (x_id)` (PostgreSQL 15+) agar `family_id` tidak ikut dikosongkan.
3. RLS tabel anak: `is_family_owner(family_id)` langsung.
4. `family_id` immutable di semua tabel (trigger menolak UPDATE yang mengubahnya).
5. Aturan untuk modul baru: tabel privat wajib punya `family_id`; rujukan ke tabel family lain wajib composite FK.

Satu penyesuaian: `workout_plan_items.exercise_id` berubah dari `restrict` menjadi `no action` (tetap menolak hapus exercise yang dipakai, tetapi dicek di akhir statement agar cascade dari family tidak gagal oleh urutan eksekusi).

## Konsekuensi
- (+) Lintas-family ditolak oleh database, bukan hanya aplikasi. RLS tabel anak lebih sederhana dan murah.
- (+) Tidak bergantung pada disiplin kode klien.
- (−) Kolom `family_id` redundan di tabel anak; dijaga trigger dan FK.
- (−) Butuh PostgreSQL 15+ (Supabase saat ini memenuhi; cek `select version()`). Fallback untuk versi lama: trigger validasi (dokumentasi di 002).
- (−) Kode error hapus exercise yang dipakai menjadi 23503, bukan 23001.
- Alternatif ditolak: hanya trigger validasi per tabel (tidak menutup celah secara struktural, lebih banyak kode kustom).
