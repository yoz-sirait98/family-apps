-- Verifikasi 011_krl_module (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 011_krl_module.sql.

-- Q1. Ledger mencatat versi 011.
select (select count(*) from public.schema_migrations where version = '011') = 1 as ok_ledger_011;

-- Q2. Tabel modul ada dan RLS aktif.
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'krl_favorite_routes';

-- Q3. Policy RLS tabel modul.
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename = 'krl_favorite_routes';

-- Q4. Privilege matrix: anon diblokir; authenticated punya akses tabel.
select
  not has_table_privilege('anon', 'public.krl_favorite_routes', 'select') as favorites_anon_blocked,
  has_table_privilege('authenticated', 'public.krl_favorite_routes', 'select,insert,update,delete') as favorites_auth_ok;

-- Q5. Index utama tersedia.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname = 'idx_krl_favorite_routes_family_created';

-- Q6. Constraint integritas dan composite FK tersedia (pasangan unik per keluarga).
select conrelid::regclass as table_name, conname, contype
from pg_constraint
where conname in (
  'krl_favorite_routes_family_id_id_key',
  'krl_favorite_routes_family_pair_key',
  'krl_favorite_routes_label_length',
  'krl_favorite_routes_origin_format',
  'krl_favorite_routes_destination_format',
  'krl_favorite_routes_pair_distinct'
)
order by conname;

-- Q7. Trigger updated_at dan immutable family_id terpasang.
select event_object_table, trigger_name
from information_schema.triggers
where trigger_schema = 'public'
  and trigger_name in (
    'trg_krl_favorite_routes_updated_at',
    'trg_krl_favorite_routes_family_id_immutable'
  )
order by trigger_name;
