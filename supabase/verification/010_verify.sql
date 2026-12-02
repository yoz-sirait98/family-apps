-- Verifikasi 010_shopping_module (READ-ONLY, hanya SELECT)
-- Jalankan di Supabase Dashboard > SQL Editor sesudah menjalankan 010_shopping_module.sql.

-- Q1. Ledger mencatat versi 010.
select (select count(*) from public.schema_migrations where version = '010') = 1 as ok_ledger_010;

-- Q2. Semua tabel modul ada dan RLS aktif.
select c.relname, c.relrowsecurity
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('shopping_lists', 'shopping_items')
order by c.relname;

-- Q3. Policy RLS per tabel modul.
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in ('shopping_lists', 'shopping_items')
order by tablename;

-- Q4. Privilege matrix: anon diblokir; authenticated punya akses tabel dan fungsi RPC.
select
  not has_table_privilege('anon', 'public.shopping_lists', 'select') as lists_anon_blocked,
  not has_table_privilege('anon', 'public.shopping_items', 'select') as items_anon_blocked,
  has_table_privilege('authenticated', 'public.shopping_lists', 'select,insert,update,delete') as lists_auth_ok,
  has_table_privilege('authenticated', 'public.shopping_items', 'select,insert,update,delete') as items_auth_ok,
  not has_function_privilege(
    'anon',
    'public.create_shopping_list_with_items(uuid, text, text, date, text, jsonb)',
    'execute'
  ) as create_rpc_anon_blocked,
  has_function_privilege(
    'authenticated',
    'public.create_shopping_list_with_items(uuid, text, text, date, text, jsonb)',
    'execute'
  ) as create_rpc_auth_ok,
  not has_function_privilege(
    'anon',
    'public.restock_shopping_items_to_pantry(uuid, jsonb)',
    'execute'
  ) as restock_rpc_anon_blocked,
  has_function_privilege(
    'authenticated',
    'public.restock_shopping_items_to_pantry(uuid, jsonb)',
    'execute'
  ) as restock_rpc_auth_ok;

-- Q5. Index utama tersedia.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'idx_shopping_lists_family_status_date',
    'idx_shopping_items_list_checked_sort',
    'idx_shopping_items_family',
    'idx_shopping_items_assigned_member',
    'idx_shopping_items_source_recipe'
  )
order by indexname;

-- Q6. Constraint integritas dan composite FK tersedia.
select conrelid::regclass as table_name, conname, contype
from pg_constraint
where conname in (
  'shopping_lists_family_id_id_key',
  'shopping_lists_status_valid',
  'shopping_lists_completed_consistency',
  'shopping_items_category_valid',
  'shopping_items_quantity_positive',
  'shopping_items_price_positive',
  'shopping_items_checked_consistency',
  'shopping_items_list_family_fkey',
  'shopping_items_member_family_fkey',
  'shopping_items_recipe_family_fkey'
)
order by conname;

-- Q7. Trigger updated_at, set_child_family_id, dan immutable family_id terpasang.
select event_object_table, trigger_name
from information_schema.triggers
where trigger_schema = 'public'
  and trigger_name in (
    'trg_shopping_lists_updated_at',
    'trg_shopping_lists_family_id_immutable',
    'trg_shopping_items_set_family_id',
    'trg_shopping_items_updated_at',
    'trg_shopping_items_family_id_immutable'
  )
order by trigger_name;

-- Q8. Pastikan kedua fungsi RPC berjalan sebagai SECURITY INVOKER (prosecdef = false).
select p.proname, p.prosecdef
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('create_shopping_list_with_items', 'restock_shopping_items_to_pantry')
order by p.proname;
