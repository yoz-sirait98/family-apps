-- Pemulihan (rollback) untuk 003_recipes_module.sql
-- Catatan: bucket "recipe-images" sengaja TIDAK dihapus otomatis bila sudah berisi
-- objek foto milik keluarga agar tidak menghilangkan file secara tidak sengaja.
-- Hapus isi bucket melalui Supabase Dashboard > Storage terlebih dahulu jika ingin
-- menghapus bucket secara penuh.

begin;

drop function if exists public.save_recipe(
  uuid, uuid, uuid, text, text, numeric, integer, integer, text, text, text, text, boolean, jsonb, jsonb
);

drop index if exists public.idx_recipes_family_active_updated;

alter table public.recipe_steps
  drop constraint if exists recipe_steps_image_family_path;

alter table public.recipes
  drop constraint if exists recipes_cover_image_family_path;

drop policy if exists recipe_images_select_own on storage.objects;
drop policy if exists recipe_images_insert_own on storage.objects;
drop policy if exists recipe_images_update_own on storage.objects;
drop policy if exists recipe_images_delete_own on storage.objects;

-- Hapus bucket hanya bila masih kosong agar aman terhadap data existing.
delete from storage.buckets b
where b.id = 'recipe-images'
  and not exists (select 1 from storage.objects o where o.bucket_id = b.id);

-- Hapus fungsi can_access_family_storage hanya bila tidak dipakai policy bucket lain.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and (qual ilike '%can_access_family_storage%' or with_check ilike '%can_access_family_storage%')
  ) then
    drop function if exists public.can_access_family_storage(text);
  end if;
end $$;

delete from public.schema_migrations where version = '003';

commit;
