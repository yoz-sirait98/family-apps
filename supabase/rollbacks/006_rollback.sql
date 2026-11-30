-- Pemulihan (rollback) untuk 006_pantry_module.sql
-- PERHATIAN: Menghapus tabel pantry_items akan menghapus data stok kulkas keluarga.

begin;

drop policy if exists pantry_items_owner_all on public.pantry_items;
drop trigger if exists trg_pantry_items_updated_at on public.pantry_items;
drop index if exists public.idx_pantry_items_family_status_expiry;
drop table if exists public.pantry_items;

delete from public.schema_migrations where version = '006';

commit;
