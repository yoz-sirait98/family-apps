-- Pemulihan 011_krl_module
-- PERINGATAN: Menghapus tabel rute KRL tersimpan dan seluruh datanya secara permanen.
-- Jalankan hanya bila ingin membatalkan migration 011 di lingkungan pengembangan/staging.

begin;

drop table if exists public.krl_favorite_routes;

delete from public.schema_migrations where version = '011';

commit;
