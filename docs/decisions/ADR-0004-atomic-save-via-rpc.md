# ADR-0004: Penyimpanan atomik via RPC SECURITY INVOKER

Status: Proposed (menunggu persetujuan pemilik produk) · Implementasi: migration 003 (resep), 004 (workout plan)

## Konteks
Resep = induk + ingredients + steps; workout plan = induk + items. supabase-js tidak punya transaksi multi-statement, sehingga penyimpanan bertahap bisa meninggalkan data setengah jadi. Audit D7.

## Keputusan
- Fungsi Postgres `save_recipe(...)` dan `save_workout_plan(...)` menerima induk + daftar anak (jsonb) dan menyimpan semuanya dalam satu transaksi. Mengembalikan id induk.
- `SECURITY INVOKER` dengan `set search_path = ''`: RLS dan composite FK tetap berlaku sebagai pemanggil. Tidak memakai `SECURITY DEFINER`.
- Mode update: validasi induk milik family pemanggil (RLS), hapus anak lama lalu insert ulang dengan `sort_order` dari urutan array. `family_id` anak diisi trigger (ADR-0001).
- Validasi input dalam fungsi (jumlah item, field wajib, tipe jsonb) dengan error yang jelas; batasan dasar tetap di constraint tabel.
- Hak eksekusi: `revoke execute ... from public, anon`; `grant execute ... to authenticated`.
- Repository frontend memanggil `supabase.rpc(...)`; komponen UI tidak memanggil langsung.

## Konsekuensi
- (+) Tidak ada data setengah tersimpan; satu round-trip.
- (+) Tidak ada eskalasi hak karena INVOKER.
- (−) Logika simpan ada di SQL (perlu review dan test SQL); perubahan bentuk payload = migration baru.
- (−) Delete-lalu-insert anak mengganti id anak; tidak masalah selama tidak ada tabel lain yang merujuk anak tersebut (sesi workout memakai snapshot, bukan FK ke plan item).
