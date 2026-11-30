-- Verifikasi 005_ai_foundation (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 005_ai_foundation.sql.

-- Q1. Ledger mencatat versi 005. Harapan: ok_ledger_005 = true.
select (select count(*) from public.schema_migrations where version = '005') = 1 as ok_ledger_005;

-- Q2. Tabel ai_usage_logs ada dan RLS aktif. Harapan: relrowsecurity = true.
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'ai_usage_logs';

-- Q3. Policy RLS: hanya SELECT dan INSERT untuk role authenticated (append-only).
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'ai_usage_logs'
order by policyname;

-- Q4. Privilege matrix: anon diblokir total; authenticated hanya punya SELECT & INSERT.
select
  not has_table_privilege('anon', 'public.ai_usage_logs', 'select') as anon_select_blocked,
  not has_table_privilege('anon', 'public.ai_usage_logs', 'insert') as anon_insert_blocked,
  has_table_privilege('authenticated', 'public.ai_usage_logs', 'select') as auth_select_ok,
  has_table_privilege('authenticated', 'public.ai_usage_logs', 'insert') as auth_insert_ok,
  not has_table_privilege('authenticated', 'public.ai_usage_logs', 'update') as auth_update_blocked,
  not has_table_privilege('authenticated', 'public.ai_usage_logs', 'delete') as auth_delete_blocked;

-- Q5. Index kuota harian tersedia.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname = 'idx_ai_usage_logs_family_created';
