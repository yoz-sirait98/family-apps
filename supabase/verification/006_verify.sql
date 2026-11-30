-- Verifikasi 006_pantry_module (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 006_pantry_module.sql.

-- Q1. Ledger mencatat versi 006.
select (select count(*) from public.schema_migrations where version = '006') = 1 as ok_ledger_006;

-- Q2. Tabel pantry_items ada dan RLS aktif.
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'pantry_items';

-- Q3. Policy RLS untuk pantry_items.
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'pantry_items';

-- Q4. Privilege matrix: anon diblokir; authenticated punya SELECT, INSERT, UPDATE, DELETE.
select
  not has_table_privilege('anon', 'public.pantry_items', 'select') as anon_blocked,
  has_table_privilege('authenticated', 'public.pantry_items', 'select') as auth_select_ok,
  has_table_privilege('authenticated', 'public.pantry_items', 'insert') as auth_insert_ok,
  has_table_privilege('authenticated', 'public.pantry_items', 'update') as auth_update_ok,
  has_table_privilege('authenticated', 'public.pantry_items', 'delete') as auth_delete_ok;

-- Q5. Index kadaluarsa tersedia.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname = 'idx_pantry_items_family_status_expiry';
