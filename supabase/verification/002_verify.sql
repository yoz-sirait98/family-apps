-- =====================================================================
-- Verifikasi 002_hardening (READ-ONLY, hanya SELECT)
-- Jalankan di SQL Editor setelah 002. Tiap query berdiri sendiri;
-- jalankan satu per satu atau pilih blok. Hasil yang diharapkan ada
-- di komentar. Kolom "ok" harus true.
-- =====================================================================

-- Q0. Versi Postgres dan ledger.
select current_setting('server_version') as server_version,
       (select count(*) from public.schema_migrations where version = '002') = 1 as ok_ledger_002;

-- Q1. RLS aktif di semua tabel public. Harapan: 0 baris ber-ok=false.
select c.relname as table_name, c.relrowsecurity as rls_enabled, c.relrowsecurity as ok
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- Q2. Daftar policy. Harapan:
--  * families: select_own (SELECT), insert_own (INSERT), update_own (UPDATE), TANPA DELETE/ALL
--  * tabel anak: *_owner_all (ALL) dengan qual = is_family_owner(family_id) tanpa "exists"
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- Q3. Policy yang menyimpang. Harapan: 0 baris.
select tablename, policyname, 'families masih punya policy ALL/DELETE' as issue
from pg_policies
where schemaname = 'public' and tablename = 'families' and cmd in ('ALL', 'DELETE')
union all
select tablename, policyname, 'policy tabel anak masih memakai subquery'
from pg_policies
where schemaname = 'public'
  and tablename in ('recipe_ingredients','recipe_steps','workout_plan_items','workout_session_items')
  and (qual ilike '%exists%' or with_check ilike '%exists%')
union all
select tablename, policyname, 'policy untuk role selain authenticated'
from pg_policies
where schemaname = 'public' and not (roles = '{authenticated}');

-- Q4. Foreign key di schema public. Harapan: FK ke tabel induk berbentuk
--     FOREIGN KEY (family_id, x_id) REFERENCES induk(family_id, id)
--     dengan on delete sesuai desain (set null (x_id), cascade, NO ACTION).
select conrelid::regclass as child, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'f' and connamespace = 'public'::regnamespace
order by conrelid::regclass::text, conname;

-- Q5. FK single-column legacy yang masih tersisa ke tabel induk bertipe
--     "punya family_id". Harapan: 0 baris.
select c.conrelid::regclass as child, c.conname, pg_get_constraintdef(c.oid) as definition
from pg_constraint c
where c.contype = 'f'
  and c.connamespace = 'public'::regnamespace
  and array_length(c.conkey, 1) = 1
  and c.confrelid::regclass::text in (
    'recipe_categories','recipes','exercise_categories','exercises',
    'workout_plans','workout_sessions','family_members'
  );

-- Q6. Unique (family_id, id) pada tabel induk. Harapan: 7 baris.
select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'u' and conname like '%\_family\_id\_id\_key'
order by 1;

-- Q7. Check constraint baru. Harapan: 14 baris.
select conrelid::regclass as tbl, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where contype = 'c'
  and conname in (
    'recipes_servings_positive','recipe_ingredients_quantity_nonnegative',
    'exercises_default_duration_nonnegative','workout_plans_duration_nonnegative',
    'workout_plan_items_duration_nonnegative','workout_plan_items_rest_nonnegative',
    'workout_session_items_sets_nonnegative','workout_session_items_reps_nonnegative',
    'workout_session_items_duration_nonnegative','workout_session_items_weight_nonnegative',
    'workout_sessions_completed_has_timestamp','workout_sessions_in_progress_has_start',
    'workout_sessions_completed_at_requires_completed','workout_sessions_time_order'
  )
order by 1, 2;

-- Q8. family_id tabel anak: NOT NULL dan ada. Harapan: 4 baris, is_nullable = NO.
select table_name, column_name, is_nullable, is_nullable = 'NO' as ok
from information_schema.columns
where table_schema = 'public' and column_name = 'family_id'
  and table_name in ('recipe_ingredients','recipe_steps','workout_plan_items','workout_session_items');

-- Q9. Mismatch family_id anak vs induk dan NULL. Harapan: semua count = 0.
select 'recipe_ingredients vs recipes' as check_name, count(*) as bad
from public.recipe_ingredients c join public.recipes p on p.id = c.recipe_id
where c.family_id is distinct from p.family_id
union all
select 'recipe_steps vs recipes', count(*)
from public.recipe_steps c join public.recipes p on p.id = c.recipe_id
where c.family_id is distinct from p.family_id
union all
select 'workout_plan_items vs workout_plans', count(*)
from public.workout_plan_items c join public.workout_plans p on p.id = c.plan_id
where c.family_id is distinct from p.family_id
union all
select 'workout_plan_items vs exercises', count(*)
from public.workout_plan_items c join public.exercises p on p.id = c.exercise_id
where c.family_id is distinct from p.family_id
union all
select 'workout_session_items vs workout_sessions', count(*)
from public.workout_session_items c join public.workout_sessions p on p.id = c.session_id
where c.family_id is distinct from p.family_id
union all
select 'workout_session_items vs exercises', count(*)
from public.workout_session_items c join public.exercises p on p.id = c.exercise_id
where c.family_id is distinct from p.family_id
union all
select 'recipes vs recipe_categories', count(*)
from public.recipes c join public.recipe_categories p on p.id = c.category_id
where c.family_id is distinct from p.family_id
union all
select 'exercises vs exercise_categories', count(*)
from public.exercises c join public.exercise_categories p on p.id = c.category_id
where c.family_id is distinct from p.family_id
union all
select 'workout_sessions vs workout_plans', count(*)
from public.workout_sessions c join public.workout_plans p on p.id = c.plan_id
where c.family_id is distinct from p.family_id
union all
select 'workout_sessions vs family_members', count(*)
from public.workout_sessions c join public.family_members p on p.id = c.member_id
where c.family_id is distinct from p.family_id
union all
select 'child rows with NULL family_id', (
  (select count(*) from public.recipe_ingredients where family_id is null) +
  (select count(*) from public.recipe_steps where family_id is null) +
  (select count(*) from public.workout_plan_items where family_id is null) +
  (select count(*) from public.workout_session_items where family_id is null)
);

-- Q10. Trigger non-internal di public. Harapan:
--  * trg_*_updated_at (9), trg_*_set_family_id (4), trg_*_family_id_immutable (12),
--    trg_families_create_settings (1)
select c.relname as tbl, t.tgname, pg_get_triggerdef(t.oid) as definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
order by c.relname, t.tgname;

-- Q11. Index penting. Harapan: semua nama di bawah muncul (12 baris).
select schemaname, tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and indexname in (
    'idx_exercises_category','idx_workout_plan_items_exercise',
    'idx_workout_session_items_exercise','idx_workout_sessions_plan',
    'idx_recipes_family_favorite','idx_recipes_family_created',
    'idx_recipe_ingredients_family','idx_recipe_steps_family',
    'idx_workout_plan_items_family','idx_workout_session_items_family',
    'recipe_categories_family_lower_name_uq','exercise_categories_family_lower_name_uq'
  )
order by tablename, indexname;

-- Q12. Privilege anon. Harapan: 0 baris pada kedua query.
select table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and grantee = 'anon';

select p.proname,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_execute
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('is_family_owner','set_updated_at','set_child_family_id',
                    'prevent_family_id_change','handle_new_family')
  and has_function_privilege('anon', p.oid, 'execute');

-- Q13. authenticated tidak boleh DELETE families dan tidak boleh
--      mengeksekusi fungsi trigger. Harapan: ok semua true.
select 'authenticated tanpa DELETE di families' as check_name,
       not has_table_privilege('authenticated', 'public.families', 'delete') as ok
union all
select 'authenticated tetap bisa is_family_owner',
       has_function_privilege('authenticated', 'public.is_family_owner(uuid)', 'execute')
union all
select 'authenticated tidak bisa set_child_family_id',
       not has_function_privilege('authenticated', 'public.set_child_family_id()', 'execute');

-- Q14. Properti fungsi: SECURITY DEFINER hanya is_family_owner dan
--      handle_new_family; semua search_path kosong.
select p.proname, p.prosecdef as security_definer, p.proconfig as config,
       coalesce(p.proconfig @> array['search_path=""'], false) as search_path_empty
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('is_family_owner','set_child_family_id',
                    'prevent_family_id_change','handle_new_family')
order by p.proname;

-- Q15. Setup household: family tanpa app_settings. Harapan: 0.
select count(*) as families_without_settings
from public.families f
where not exists (select 1 from public.app_settings s where s.family_id = f.id);

-- Q16. Duplikat nama kategori case-insensitive. Harapan: 0 baris.
select 'recipe_categories' as tbl, family_id, lower(name) as name_lc, count(*)
from public.recipe_categories group by family_id, lower(name) having count(*) > 1
union all
select 'exercise_categories', family_id, lower(name), count(*)
from public.exercise_categories group by family_id, lower(name) having count(*) > 1;

-- Q17. Pelanggaran status vs timestamp pada sesi. Harapan: 0.
select count(*) as bad_sessions
from public.workout_sessions
where not (status <> 'completed' or completed_at is not null)
   or not (status <> 'in_progress' or started_at is not null)
   or not (completed_at is null or status = 'completed')
   or not (started_at is null or completed_at is null or completed_at >= started_at);
