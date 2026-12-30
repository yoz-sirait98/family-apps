-- Pemulihan (rollback) untuk 012_makeup_module.sql
-- PERHATIAN: Menghapus tabel makeup_items akan menghapus seluruh catatan produk makeup keluarga.
-- Objek di bucket makeup-images juga perlu dikosongkan manual di Storage bila ingin menghapus bucket.

begin;

drop policy if exists makeup_images_select_own on storage.objects;
drop policy if exists makeup_images_insert_own on storage.objects;
drop policy if exists makeup_images_update_own on storage.objects;
drop policy if exists makeup_images_delete_own on storage.objects;

drop policy if exists makeup_items_owner_all on public.makeup_items;
drop trigger if exists trg_makeup_items_updated_at on public.makeup_items;
drop trigger if exists trg_makeup_items_family_id_immutable on public.makeup_items;
drop index if exists public.idx_makeup_items_family_status_created;
drop index if exists public.idx_makeup_items_family_member;
drop table if exists public.makeup_items;

delete from public.schema_migrations where version = '012';

commit;
