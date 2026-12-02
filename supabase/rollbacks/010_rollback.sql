-- Pemulihan 010_shopping_module
-- PERINGATAN: Menghapus tabel daftar belanja dan seluruh datanya secara permanen.
-- Jalankan hanya bila ingin membatalkan migration 010 di lingkungan pengembangan/staging.

begin;

drop function if exists public.restock_shopping_items_to_pantry(uuid, jsonb);
drop function if exists public.create_shopping_list_with_items(uuid, text, text, date, text, jsonb);
drop table if exists public.shopping_items;
drop table if exists public.shopping_lists;

delete from public.schema_migrations where version = '010';

commit;
