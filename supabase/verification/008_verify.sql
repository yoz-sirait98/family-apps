-- Verifikasi 008_cycle_module (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 008_cycle_module.sql.

-- Q1. Ledger mencatat versi 008.
select (select count(*) from public.schema_migrations where version = '008') = 1 as ok_ledger_008;

-- Q2. Semua tabel modul ada dan RLS aktif.
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('cycle_profiles', 'cycle_periods', 'cycle_day_logs', 'cycle_day_symptoms')
order by c.relname;

-- Q3. Policy RLS per tabel modul.
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in ('cycle_profiles', 'cycle_periods', 'cycle_day_logs', 'cycle_day_symptoms')
order by tablename;

-- Q4. Privilege matrix: anon diblokir; authenticated punya SELECT/INSERT/UPDATE/DELETE.
select
  not has_table_privilege('anon', 'public.cycle_profiles', 'select') as profiles_anon_blocked,
  not has_table_privilege('anon', 'public.cycle_periods', 'select') as periods_anon_blocked,
  not has_table_privilege('anon', 'public.cycle_day_logs', 'select') as logs_anon_blocked,
  not has_table_privilege('anon', 'public.cycle_day_symptoms', 'select') as symptoms_anon_blocked,
  has_table_privilege('authenticated', 'public.cycle_profiles', 'select,insert,update,delete') as profiles_auth_ok,
  has_table_privilege('authenticated', 'public.cycle_periods', 'select,insert,update,delete') as periods_auth_ok,
  has_table_privilege('authenticated', 'public.cycle_day_logs', 'select,insert,update,delete') as logs_auth_ok,
  has_table_privilege('authenticated', 'public.cycle_day_symptoms', 'select,insert,update,delete') as symptoms_auth_ok;

-- Q5. Index utama tersedia.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'idx_cycle_profiles_family_member',
    'idx_cycle_periods_family_member_started',
    'idx_cycle_day_logs_family_member_date',
    'idx_cycle_day_symptoms_log',
    'idx_cycle_day_symptoms_family'
  )
order by indexname;

-- Q6. Constraint penting ada (unik per anggota/tanggal dan rentang tanggal).
select conrelid::regclass as table_name, conname, contype
from pg_constraint
where conname in (
  'cycle_profiles_member_unique',
  'cycle_periods_member_start_unique',
  'cycle_periods_end_after_start',
  'cycle_day_logs_member_date_unique',
  'cycle_day_symptoms_log_symptom_unique',
  'cycle_day_symptoms_valid'
)
order by conname;

-- Q7. Fungsi RPC ada, SECURITY INVOKER, dan hanya authenticated yang boleh mengeksekusi.
select
  p.proname,
  p.prosecdef as security_definer,
  has_function_privilege('authenticated', p.oid, 'execute') as auth_execute_ok,
  not has_function_privilege('anon', p.oid, 'execute') as anon_execute_blocked
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = 'save_cycle_day_log';

-- Q8. Trigger utama terpasang.
select event_object_table, trigger_name
from information_schema.triggers
where trigger_schema = 'public'
  and trigger_name in (
    'trg_cycle_profiles_updated_at',
    'trg_cycle_periods_updated_at',
    'trg_cycle_day_logs_updated_at',
    'trg_cycle_day_symptoms_set_family_id'
  )
order by trigger_name;
