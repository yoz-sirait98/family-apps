-- Verifikasi 009_health_module (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 009_health_module.sql.

-- Q1. Ledger mencatat versi 009.
select (select count(*) from public.schema_migrations where version = '009') = 1 as ok_ledger_009;

-- Q2. Semua tabel modul ada dan RLS aktif.
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'health_profiles', 'health_vaccinations', 'health_medications',
    'health_measurements', 'health_visits'
  )
order by c.relname;

-- Q3. Policy RLS per tabel modul.
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in (
    'health_profiles', 'health_vaccinations', 'health_medications',
    'health_measurements', 'health_visits'
  )
order by tablename;

-- Q4. Privilege matrix: anon diblokir; authenticated punya SELECT/INSERT/UPDATE/DELETE.
select
  not has_table_privilege('anon', 'public.health_profiles', 'select') as profiles_anon_blocked,
  not has_table_privilege('anon', 'public.health_vaccinations', 'select') as vaccinations_anon_blocked,
  not has_table_privilege('anon', 'public.health_medications', 'select') as medications_anon_blocked,
  not has_table_privilege('anon', 'public.health_measurements', 'select') as measurements_anon_blocked,
  not has_table_privilege('anon', 'public.health_visits', 'select') as visits_anon_blocked,
  has_table_privilege('authenticated', 'public.health_profiles', 'select,insert,update,delete') as profiles_auth_ok,
  has_table_privilege('authenticated', 'public.health_vaccinations', 'select,insert,update,delete') as vaccinations_auth_ok,
  has_table_privilege('authenticated', 'public.health_medications', 'select,insert,update,delete') as medications_auth_ok,
  has_table_privilege('authenticated', 'public.health_measurements', 'select,insert,update,delete') as measurements_auth_ok,
  has_table_privilege('authenticated', 'public.health_visits', 'select,insert,update,delete') as visits_auth_ok;

-- Q5. Index utama tersedia.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'idx_health_profiles_family_member',
    'idx_health_vaccinations_member_due',
    'idx_health_medications_member_active',
    'idx_health_measurements_member_date',
    'idx_health_visits_member_date',
    'idx_health_visits_member_follow_up'
  )
order by indexname;

-- Q6. Constraint penting ada (tanggal wajib, urutan tanggal, rentang angka).
select conrelid::regclass as table_name, conname, contype
from pg_constraint
where conname in (
  'health_profiles_member_unique',
  'health_profiles_blood_type_valid',
  'health_vaccinations_date_present',
  'health_vaccinations_date_order',
  'health_medications_date_order',
  'health_measurements_has_value',
  'health_measurements_weight_range',
  'health_visits_follow_up_order'
)
order by conname;

-- Q7. Trigger updated_at dan immutable family_id terpasang.
select event_object_table, trigger_name
from information_schema.triggers
where trigger_schema = 'public'
  and trigger_name in (
    'trg_health_profiles_updated_at',
    'trg_health_vaccinations_updated_at',
    'trg_health_medications_updated_at',
    'trg_health_measurements_updated_at',
    'trg_health_visits_updated_at',
    'trg_health_profiles_family_id_immutable',
    'trg_health_vaccinations_family_id_immutable',
    'trg_health_medications_family_id_immutable',
    'trg_health_measurements_family_id_immutable',
    'trg_health_visits_family_id_immutable'
  )
order by trigger_name;
