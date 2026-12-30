-- Verifikasi 012_makeup_module (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 012_makeup_module.sql.

-- Q1. Ledger mencatat versi 012.
select (select count(*) from public.schema_migrations where version = '012') = 1 as ok_ledger_012;

-- Q2. Tabel makeup_items ada dan RLS aktif.
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'makeup_items';

-- Q3. Policy RLS untuk makeup_items.
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'makeup_items';

-- Q4. Privilege matrix: anon diblokir; authenticated punya SELECT, INSERT, UPDATE, DELETE.
select
  not has_table_privilege('anon', 'public.makeup_items', 'select') as anon_blocked,
  has_table_privilege('authenticated', 'public.makeup_items', 'select') as auth_select_ok,
  has_table_privilege('authenticated', 'public.makeup_items', 'insert') as auth_insert_ok,
  has_table_privilege('authenticated', 'public.makeup_items', 'update') as auth_update_ok,
  has_table_privilege('authenticated', 'public.makeup_items', 'delete') as auth_delete_ok;

-- Q5. Index tersedia.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'makeup_items';

-- Q6. Bucket privat makeup-images dan 4 policy storage.objects tersedia.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id = 'makeup-images';

select policyname, cmd, roles
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like 'makeup_images_%';
