-- =====================================================================
-- Rollback untuk 002_hardening (STATUS: DRAFT)
--
-- Tujuan: mengembalikan skema ke bentuk 001 tanpa menghapus data.
-- Jalankan hanya jika 002 sudah dijalankan dan ada masalah.
-- Satu transaksi; aman dijalankan ulang (idempotent).
--
-- Yang DIKEMBALIKAN: policy 001 (termasuk families_owner_all), FK
--   single-column 001, trigger/fungsi baru dihapus, constraint/index baru
--   dihapus, ledger '002' dihapus.
-- Yang SENGAJA TIDAK dikembalikan:
--   * Kolom family_id di tabel anak: dibiarkan (NOT NULL dilepas agar
--     insert gaya 001 tanpa family_id tetap jalan). Data tidak hilang.
--     Opsi drop kolom ada di bagian akhir (dikomentari).
--   * Baris app_settings hasil backfill.
--   * Pencabutan privilege anon dan default privileges: lebih aman
--     dibiarkan. Untuk mengembalikan, lihat bagian akhir (dikomentari).
--   * FK exercise_id plan items kembali RESTRICT (semantik 001).
--
-- PERINGATAN: setelah rollback, policy families kembali mengizinkan
-- delete dan insert oleh user terautentikasi mana pun (kondisi 001).
-- =====================================================================

begin;

-- 1. Policy families kembali seperti 001.
drop policy if exists families_select_own on public.families;
drop policy if exists families_insert_own on public.families;
drop policy if exists families_update_own on public.families;
drop policy if exists families_owner_all on public.families;
create policy families_owner_all on public.families
  for all to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));
grant delete on public.families to authenticated;

-- 2. Hapus trigger/fungsi setup household.
drop trigger if exists trg_families_create_settings on public.families;
drop function if exists public.handle_new_family();

-- 3. Hapus trigger family_id immutable dan pengisi family_id.
do $$
declare t text;
begin
  foreach t in array array[
    'family_members','app_settings','recipe_categories','recipes',
    'recipe_ingredients','recipe_steps','exercise_categories','exercises',
    'workout_plans','workout_plan_items','workout_sessions','workout_session_items'
  ]
  loop
    execute format('drop trigger if exists trg_%I_family_id_immutable on public.%I', t, t);
  end loop;
end $$;

drop trigger if exists trg_recipe_ingredients_set_family_id on public.recipe_ingredients;
drop trigger if exists trg_recipe_steps_set_family_id on public.recipe_steps;
drop trigger if exists trg_workout_plan_items_set_family_id on public.workout_plan_items;
drop trigger if exists trg_workout_session_items_set_family_id on public.workout_session_items;
drop function if exists public.prevent_family_id_change();
drop function if exists public.set_child_family_id();

-- 4. Policy tabel anak kembali ke versi subquery 001.
drop policy if exists recipe_ingredients_owner_all on public.recipe_ingredients;
create policy recipe_ingredients_owner_all on public.recipe_ingredients
for all to authenticated
using (exists (select 1 from public.recipes r where r.id = recipe_id and public.is_family_owner(r.family_id)))
with check (exists (select 1 from public.recipes r where r.id = recipe_id and public.is_family_owner(r.family_id)));

drop policy if exists recipe_steps_owner_all on public.recipe_steps;
create policy recipe_steps_owner_all on public.recipe_steps
for all to authenticated
using (exists (select 1 from public.recipes r where r.id = recipe_id and public.is_family_owner(r.family_id)))
with check (exists (select 1 from public.recipes r where r.id = recipe_id and public.is_family_owner(r.family_id)));

drop policy if exists workout_plan_items_owner_all on public.workout_plan_items;
create policy workout_plan_items_owner_all on public.workout_plan_items
for all to authenticated
using (exists (select 1 from public.workout_plans p where p.id = plan_id and public.is_family_owner(p.family_id)))
with check (exists (select 1 from public.workout_plans p where p.id = plan_id and public.is_family_owner(p.family_id)));

drop policy if exists workout_session_items_owner_all on public.workout_session_items;
create policy workout_session_items_owner_all on public.workout_session_items
for all to authenticated
using (exists (select 1 from public.workout_sessions s where s.id = session_id and public.is_family_owner(s.family_id)))
with check (exists (select 1 from public.workout_sessions s where s.id = session_id and public.is_family_owner(s.family_id)));

-- 5. FK composite -> FK single-column 001 (nama default Postgres
--    <tabel>_<kolom>_fkey, semantik on delete 001).
do $$
declare r record;
begin
  for r in
    select * from (values
      ('recipes',               'recipe_categories',  'category_id', 'recipes_category_family_fkey',               'set null'),
      ('recipe_ingredients',    'recipes',            'recipe_id',   'recipe_ingredients_recipe_family_fkey',      'cascade'),
      ('recipe_steps',          'recipes',            'recipe_id',   'recipe_steps_recipe_family_fkey',            'cascade'),
      ('exercises',             'exercise_categories','category_id', 'exercises_category_family_fkey',             'set null'),
      ('workout_plan_items',    'workout_plans',      'plan_id',     'workout_plan_items_plan_family_fkey',        'cascade'),
      ('workout_plan_items',    'exercises',          'exercise_id', 'workout_plan_items_exercise_family_fkey',    'restrict'),
      ('workout_sessions',      'workout_plans',      'plan_id',     'workout_sessions_plan_family_fkey',          'set null'),
      ('workout_sessions',      'family_members',     'member_id',   'workout_sessions_member_family_fkey',        'set null'),
      ('workout_session_items', 'workout_sessions',   'session_id',  'workout_session_items_session_family_fkey',  'cascade'),
      ('workout_session_items', 'exercises',          'exercise_id', 'workout_session_items_exercise_family_fkey', 'set null')
    ) as v(child, parent, col, new_name, on_delete)
  loop
    execute format('alter table public.%I drop constraint if exists %I', r.child, r.new_name);

    if not exists (
      select 1
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.conrelid = format('public.%I', r.child)::regclass
        and c.contype = 'f'
        and c.confrelid = format('public.%I', r.parent)::regclass
        and array_length(c.conkey, 1) = 1
        and a.attname = r.col
    ) then
      execute format(
        'alter table public.%I add constraint %I foreign key (%I) references public.%I (id) on delete %s',
        r.child, r.child || '_' || r.col || '_fkey', r.col, r.parent, r.on_delete
      );
    end if;
  end loop;
end $$;

-- 6. Unique (family_id, id) pada induk (sudah tidak dirujuk FK).
do $$
declare t text;
begin
  foreach t in array array[
    'family_members','recipe_categories','recipes',
    'exercise_categories','exercises','workout_plans','workout_sessions'
  ]
  loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_family_id_id_key');
  end loop;
end $$;

-- 7. Check constraint baru.
alter table public.recipes drop constraint if exists recipes_servings_positive;
alter table public.recipe_ingredients drop constraint if exists recipe_ingredients_quantity_nonnegative;
alter table public.exercises drop constraint if exists exercises_default_duration_nonnegative;
alter table public.workout_plans drop constraint if exists workout_plans_duration_nonnegative;
alter table public.workout_plan_items drop constraint if exists workout_plan_items_duration_nonnegative;
alter table public.workout_plan_items drop constraint if exists workout_plan_items_rest_nonnegative;
alter table public.workout_session_items drop constraint if exists workout_session_items_sets_nonnegative;
alter table public.workout_session_items drop constraint if exists workout_session_items_reps_nonnegative;
alter table public.workout_session_items drop constraint if exists workout_session_items_duration_nonnegative;
alter table public.workout_session_items drop constraint if exists workout_session_items_weight_nonnegative;
alter table public.workout_sessions drop constraint if exists workout_sessions_completed_has_timestamp;
alter table public.workout_sessions drop constraint if exists workout_sessions_in_progress_has_start;
alter table public.workout_sessions drop constraint if exists workout_sessions_completed_at_requires_completed;
alter table public.workout_sessions drop constraint if exists workout_sessions_time_order;

-- 8. Index baru.
drop index if exists public.idx_exercises_category;
drop index if exists public.idx_workout_plan_items_exercise;
drop index if exists public.idx_workout_session_items_exercise;
drop index if exists public.idx_workout_sessions_plan;
drop index if exists public.idx_recipes_family_favorite;
drop index if exists public.idx_recipes_family_created;
drop index if exists public.idx_recipe_ingredients_family;
drop index if exists public.idx_recipe_steps_family;
drop index if exists public.idx_workout_plan_items_family;
drop index if exists public.idx_workout_session_items_family;
drop index if exists public.recipe_categories_family_lower_name_uq;
drop index if exists public.exercise_categories_family_lower_name_uq;

-- 9. family_id tabel anak: dibiarkan, hanya dilonggarkan.
alter table public.recipe_ingredients alter column family_id drop not null;
alter table public.recipe_steps alter column family_id drop not null;
alter table public.workout_plan_items alter column family_id drop not null;
alter table public.workout_session_items alter column family_id drop not null;

-- 10. Ledger.
delete from public.schema_migrations where version = '002';

commit;

-- =====================================================================
-- OPSIONAL (dikomentari; jalankan manual hanya jika benar-benar perlu)
--
-- a) Drop kolom family_id tabel anak. Data family_id hilang, tetapi
--    selalu dapat dihitung ulang dari induk (parent.family_id).
--      alter table public.recipe_ingredients drop column family_id;
--      alter table public.recipe_steps drop column family_id;
--      alter table public.workout_plan_items drop column family_id;
--      alter table public.workout_session_items drop column family_id;
--
-- b) Kembalikan akses anon (TIDAK disarankan):
--      grant all on all tables in schema public to anon;
--      grant execute on function public.is_family_owner(uuid) to anon;
--      alter default privileges in schema public grant all on tables to anon;
--      alter default privileges in schema public grant execute on functions to anon;
-- =====================================================================
