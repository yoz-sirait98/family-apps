-- Verifikasi 007_workout_module (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 007_workout_module.sql.

-- Q1. Ledger mencatat versi 007. Harapan: ok_ledger_007 = true.
select (select count(*) from public.schema_migrations where version = '007') = 1 as ok_ledger_007;

-- Q2. Bucket exercise-media ada, privat (public = false), batas ukuran 5 MB, MIME terbatas.
select id,
       public = false as is_private,
       file_size_limit = 5242880 as size_limit_5mb,
       allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png'] as mime_restricted,
       (not public and file_size_limit = 5242880) as ok
from storage.buckets
where id = 'exercise-media';

-- Q3. Policy storage.objects untuk exercise-media (4 policy khusus authenticated, 0 untuk anon).
select policyname, cmd, roles
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname like 'exercise\_media\_%'
order by policyname;

-- Q4. Kolom baru pada exercises, workout_plans, workout_plan_items, workout_sessions.
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and (
    (table_name = 'exercises' and column_name = 'exercise_type')
    or (table_name = 'workout_plans' and column_name = 'member_id')
    or (table_name = 'workout_plan_items' and column_name = 'target_weight_kg')
    or (table_name = 'workout_sessions' and column_name = 'schedule_id')
  )
order by table_name, column_name;

-- Q5. Tabel baru workout_schedules dan workout_session_sets aktif RLS + policy + grants authenticated (anon ditolak).
select c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       has_table_privilege('authenticated', c.oid, 'select,insert,update,delete') as authenticated_ok,
       not has_table_privilege('anon', c.oid, 'select') as anon_blocked
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('workout_schedules', 'workout_session_sets')
order by c.relname;

-- Q6. Fungsi save_workout_plan berstatus SECURITY INVOKER, search_path kosong, anon ditolak, authenticated diizinkan.
select p.proname,
       not p.prosecdef as is_security_invoker,
       coalesce(p.proconfig @> array['search_path=""'], false) as search_path_empty,
       not has_function_privilege('anon', p.oid, 'execute') as anon_blocked,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_allowed
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname = 'save_workout_plan';
