-- Verifikasi 003_recipes_module (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 003_recipes_module.sql.

-- Q1. Ledger mencatat versi 003. Harapan: ok = true.
select (select count(*) from public.schema_migrations where version = '003') = 1 as ok_ledger_003;

-- Q2. Bucket recipe-images ada, privat (public = false), batas ukuran 5 MB, MIME terbatas.
select id,
       public = false as is_private,
       file_size_limit = 5242880 as size_limit_5mb,
       allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'] as mime_restricted,
       (not public and file_size_limit = 5242880) as ok
from storage.buckets
where id = 'recipe-images';

-- Q3. Policy storage.objects untuk recipe-images (4 policy khusus authenticated, 0 untuk anon).
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like 'recipe\_images\_%'
order by policyname;

-- Q4. Fungsi save_recipe dan can_access_family_storage berstatus SECURITY INVOKER (prosecdef = false),
--     search_path kosong, anon tidak punya EXECUTE, authenticated punya EXECUTE.
select p.proname,
       not p.prosecdef as is_security_invoker,
       coalesce(p.proconfig @> array['search_path=""'], false) as search_path_empty,
       not has_function_privilege('anon', p.oid, 'execute') as anon_blocked,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_allowed
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('can_access_family_storage', 'save_recipe')
order by p.proname;

-- Q5. Constraint path media dan index aktif tersedia.
select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conname in ('recipes_cover_image_family_path', 'recipe_steps_image_family_path')
order by 1, 2;

select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname = 'idx_recipes_family_active_updated';

-- Q6. Uji aman input buruk pada can_access_family_storage (tidak melempar error cast UUID, semua false).
select public.can_access_family_storage(null) as null_input,
       public.can_access_family_storage('') as empty_input,
       public.can_access_family_storage('bukan-uuid/foto.webp') as non_uuid_folder,
       public.can_access_family_storage('11111111-1111-1111-1111-111111111111/../rahasia.webp') as traversal_input,
       public.can_access_family_storage('11111111-1111-1111-1111-111111111111/') as empty_filename;
