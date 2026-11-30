-- =====================================================================
-- Family Apps: 002_hardening
-- STATUS: REVIEWED (lihat docs/reviews/002-review.md). Menunggu approval
--         pemilik produk. JANGAN dijalankan sebelum approval.
--
-- Tujuan:
--   Menutup temuan audit D1, D2, D8-D14 tanpa mengubah migration 001:
--   * family_id di tabel anak + composite FK -> integritas lintas-family
--     dijaga struktural oleh database (ADR-0001).
--   * RLS tabel anak jadi is_family_owner(family_id) langsung.
--   * family_id immutable, index tambahan, check constraint, unique
--     nama kategori case-insensitive.
--   * Hardening privilege anon dan policy families (tanpa delete client).
--   * Setup household atomik: app_settings dibuat otomatis per family.
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh file.
-- Satu transaksi: jika ada langkah gagal (mis. data existing melanggar
-- constraint baru), seluruh migration dibatalkan dan pesan error
-- menjelaskan penyebabnya. Tidak ada data yang dihapus.
-- Pemulihan: supabase/rollbacks/002_rollback.sql
-- Verifikasi: supabase/verification/002_verify.sql
--
-- Asumsi versi: PostgreSQL 15+ (butuh "ON DELETE SET NULL (kolom)").
-- Cek: select version(); atau show server_version_num;  (>= 150000)
-- Jika < 15, migration berhenti di bagian 0; lihat fallback di akhir file.
--
-- Perubahan semantik yang disengaja (lihat bagian 4):
--   workout_plan_items.exercise_id: RESTRICT -> NO ACTION. Tetap menolak
--   penghapusan exercise yang dipakai plan, tetapi dicek di akhir statement
--   sehingga cascade dari families/workout_plans tidak gagal oleh urutan
--   eksekusi. Kode error klien: 23503 (bukan 23001).
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Prasyarat: versi Postgres dan migration 001 sudah tercatat.
-- ---------------------------------------------------------------------
do $$
begin
  if current_setting('server_version_num')::int < 150000 then
    raise exception
      '002 membutuhkan PostgreSQL 15+ (found %). Gunakan fallback di akhir file ini.',
      current_setting('server_version');
  end if;

  if not exists (select 1 from public.schema_migrations where version = '001') then
    raise exception 'Migration 001 belum tercatat di schema_migrations. Jalankan 001 lebih dulu.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. Unique (family_id, id) pada tabel induk.
--    Diperlukan sebagai target composite FK. Tidak mengubah semantik
--    karena id sudah unik.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'family_members','recipe_categories','recipes',
    'exercise_categories','exercises','workout_plans','workout_sessions'
  ]
  loop
    if not exists (
      select 1 from pg_constraint
      where conrelid = format('public.%I', t)::regclass
        and conname = t || '_family_id_id_key'
    ) then
      execute format(
        'alter table public.%I add constraint %I unique (family_id, id)',
        t, t || '_family_id_id_key'
      );
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2. family_id pada tabel anak: tambah nullable -> backfill dari induk
--    -> NOT NULL -> index. Baris anak selalu punya induk (FK 001),
--    sehingga backfill mencakup semua baris.
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select * from (values
      ('recipe_ingredients',    'recipes',          'recipe_id'),
      ('recipe_steps',          'recipes',          'recipe_id'),
      ('workout_plan_items',    'workout_plans',    'plan_id'),
      ('workout_session_items', 'workout_sessions', 'session_id')
    ) as v(child, parent, fk_col)
  loop
    execute format('alter table public.%I add column if not exists family_id uuid', r.child);
    execute format(
      'update public.%I c set family_id = p.family_id from public.%I p where p.id = c.%I and c.family_id is null',
      r.child, r.parent, r.fk_col
    );
    execute format('alter table public.%I alter column family_id set not null', r.child);
    execute format('create index if not exists %I on public.%I (family_id)', 'idx_' || r.child || '_family', r.child);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. Trigger BEFORE INSERT pada tabel anak: isi family_id dari induk,
--    tolak jika family_id yang dikirim tidak cocok atau induk tidak
--    ditemukan. SECURITY INVOKER: induk dibaca di bawah RLS pemanggil,
--    jadi induk milik family lain tampak "tidak ada".
--    Dipanggil dengan argumen: (tabel_induk, kolom_fk_di_anak).
-- ---------------------------------------------------------------------
create or replace function public.set_child_family_id()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_parent_family uuid;
begin
  execute format('select family_id from public.%I where id = $1', tg_argv[0])
    into v_parent_family
    using (to_jsonb(new) ->> tg_argv[1])::uuid;

  if v_parent_family is null then
    raise exception 'Parent record in % not found or not accessible', tg_argv[0]
      using errcode = '23503';
  end if;

  if new.family_id is not null and new.family_id <> v_parent_family then
    raise exception 'family_id does not match parent record in %', tg_argv[0]
      using errcode = '23514';
  end if;

  new.family_id := v_parent_family;
  return new;
end;
$$;

drop trigger if exists trg_recipe_ingredients_set_family_id on public.recipe_ingredients;
create trigger trg_recipe_ingredients_set_family_id
  before insert on public.recipe_ingredients
  for each row execute function public.set_child_family_id('recipes', 'recipe_id');

drop trigger if exists trg_recipe_steps_set_family_id on public.recipe_steps;
create trigger trg_recipe_steps_set_family_id
  before insert on public.recipe_steps
  for each row execute function public.set_child_family_id('recipes', 'recipe_id');

drop trigger if exists trg_workout_plan_items_set_family_id on public.workout_plan_items;
create trigger trg_workout_plan_items_set_family_id
  before insert on public.workout_plan_items
  for each row execute function public.set_child_family_id('workout_plans', 'plan_id');

drop trigger if exists trg_workout_session_items_set_family_id on public.workout_session_items;
create trigger trg_workout_session_items_set_family_id
  before insert on public.workout_session_items
  for each row execute function public.set_child_family_id('workout_sessions', 'session_id');

-- ---------------------------------------------------------------------
-- 4. Ganti FK single-column menjadi composite FK (family_id, kolom)
--    -> induk(family_id, id). Semantik on delete dipertahankan:
--      cascade -> cascade, set null -> set null (kolom) [PG15+],
--      restrict -> no action (lihat catatan di header).
--    Nama FK lama dicari dari pg_constraint (bukan ditebak).
--    Sebelum drop/add, data existing dicek: jika ada rujukan lintas-family
--    migration berhenti dengan pesan jelas (tidak ada data diubah).
--    Idempotent: dilewati jika FK baru sudah ada.
-- ---------------------------------------------------------------------
do $$
declare
  r record;
  v_old text;
  v_bad bigint;
  v_attnum smallint;
begin
  for r in
    select * from (values
      ('recipes',                'recipe_categories',  'category_id', 'recipes_category_family_fkey',               'set null'),
      ('recipe_ingredients',     'recipes',            'recipe_id',   'recipe_ingredients_recipe_family_fkey',      'cascade'),
      ('recipe_steps',           'recipes',            'recipe_id',   'recipe_steps_recipe_family_fkey',            'cascade'),
      ('exercises',              'exercise_categories','category_id', 'exercises_category_family_fkey',             'set null'),
      ('workout_plan_items',     'workout_plans',      'plan_id',     'workout_plan_items_plan_family_fkey',        'cascade'),
      ('workout_plan_items',     'exercises',          'exercise_id', 'workout_plan_items_exercise_family_fkey',    'no action'),
      ('workout_sessions',       'workout_plans',      'plan_id',     'workout_sessions_plan_family_fkey',          'set null'),
      ('workout_sessions',       'family_members',     'member_id',   'workout_sessions_member_family_fkey',        'set null'),
      ('workout_session_items',  'workout_sessions',   'session_id',  'workout_session_items_session_family_fkey',  'cascade'),
      ('workout_session_items',  'exercises',          'exercise_id', 'workout_session_items_exercise_family_fkey', 'set null')
    ) as v(child, parent, col, new_name, on_delete)
  loop
    if exists (
      select 1 from pg_constraint
      where conrelid = format('public.%I', r.child)::regclass
        and conname = r.new_name
    ) then
      continue;
    end if;

    execute format(
      'select count(*) from public.%I c join public.%I p on p.id = c.%I where c.family_id is distinct from p.family_id',
      r.child, r.parent, r.col
    ) into v_bad;
    if v_bad > 0 then
      raise exception
        'Data lintas-family ditemukan: %.% merujuk % milik family lain (% baris). Perbaiki data dulu.',
        r.child, r.col, r.parent, v_bad;
    end if;

    select a.attnum into v_attnum
    from pg_attribute a
    where a.attrelid = format('public.%I', r.child)::regclass
      and a.attname = r.col
      and not a.attisdropped;

    for v_old in
      select c.conname
      from pg_constraint c
      where c.conrelid = format('public.%I', r.child)::regclass
        and c.contype = 'f'
        and c.confrelid = format('public.%I', r.parent)::regclass
        and c.conkey = array[v_attnum]::int2[]
    loop
      execute format('alter table public.%I drop constraint %I', r.child, v_old);
    end loop;

    execute format(
      'alter table public.%I add constraint %I foreign key (family_id, %I) references public.%I (family_id, id) on delete %s',
      r.child, r.new_name, r.col, r.parent,
      case r.on_delete
        when 'set null' then 'set null (' || quote_ident(r.col) || ')'
        else r.on_delete
      end
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 5. Policy tabel anak: is_family_owner(family_id) langsung, tanpa
--    subquery ke induk. Nama policy tetap; drop + create dalam satu
--    transaksi sehingga tidak ada celah akses.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'recipe_ingredients','recipe_steps','workout_plan_items','workout_session_items'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_family_owner(family_id)) with check (public.is_family_owner(family_id))',
      t || '_owner_all', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 6. family_id immutable di semua tabel ber-family_id.
--    Trigger hanya aktif saat nilainya benar-benar berubah (klausa WHEN).
-- ---------------------------------------------------------------------
create or replace function public.prevent_family_id_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'family_id is immutable on %', tg_table_name
    using errcode = '23000';
end;
$$;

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
    execute format(
      'create trigger trg_%I_family_id_immutable before update on public.%I for each row when (old.family_id is distinct from new.family_id) execute function public.prevent_family_id_change()',
      t, t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 7. Index yang kurang (audit D8). FK ke induk dan filter dashboard.
--    Index family_id tabel anak sudah dibuat di bagian 2.
-- ---------------------------------------------------------------------
create index if not exists idx_exercises_category
  on public.exercises (category_id);
create index if not exists idx_workout_plan_items_exercise
  on public.workout_plan_items (exercise_id);
create index if not exists idx_workout_session_items_exercise
  on public.workout_session_items (exercise_id);
create index if not exists idx_workout_sessions_plan
  on public.workout_sessions (plan_id);
create index if not exists idx_recipes_family_favorite
  on public.recipes (family_id, is_favorite);
create index if not exists idx_recipes_family_created
  on public.recipes (family_id, created_at desc);

-- ---------------------------------------------------------------------
-- 8. Check constraint. Setiap constraint diperiksa terhadap data existing
--    lebih dulu; jika ada baris melanggar, migration berhenti dengan
--    jumlah pelanggar. Nilai NULL tetap diizinkan (kolom opsional).
--    Status vs timestamp dibuat longgar: hanya aturan yang pasti salah
--    jika dilanggar.
-- ---------------------------------------------------------------------
do $$
declare
  r record;
  v_bad bigint;
begin
  for r in
    select * from (values
      ('recipes',               'recipes_servings_positive',               'servings is null or servings > 0'),
      ('recipe_ingredients',    'recipe_ingredients_quantity_nonnegative', 'quantity is null or quantity >= 0'),
      ('exercises',             'exercises_default_duration_nonnegative',  'default_duration_seconds is null or default_duration_seconds >= 0'),
      ('workout_plans',         'workout_plans_duration_nonnegative',      'estimated_duration_minutes is null or estimated_duration_minutes >= 0'),
      ('workout_plan_items',    'workout_plan_items_duration_nonnegative', 'duration_seconds is null or duration_seconds >= 0'),
      ('workout_plan_items',    'workout_plan_items_rest_nonnegative',     'rest_seconds is null or rest_seconds >= 0'),
      ('workout_session_items', 'workout_session_items_sets_nonnegative',  'sets_completed is null or sets_completed >= 0'),
      ('workout_session_items', 'workout_session_items_reps_nonnegative',  'reps_completed is null or reps_completed >= 0'),
      ('workout_session_items', 'workout_session_items_duration_nonnegative', 'duration_seconds is null or duration_seconds >= 0'),
      ('workout_session_items', 'workout_session_items_weight_nonnegative','weight_kg is null or weight_kg >= 0'),
      ('workout_sessions',      'workout_sessions_completed_has_timestamp', 'status <> ''completed'' or completed_at is not null'),
      ('workout_sessions',      'workout_sessions_in_progress_has_start',  'status <> ''in_progress'' or started_at is not null'),
      ('workout_sessions',      'workout_sessions_completed_at_requires_completed', 'completed_at is null or status = ''completed'''),
      ('workout_sessions',      'workout_sessions_time_order',             'started_at is null or completed_at is null or completed_at >= started_at')
    ) as v(tbl, cname, expr)
  loop
    if exists (
      select 1 from pg_constraint
      where conrelid = format('public.%I', r.tbl)::regclass
        and conname = r.cname
    ) then
      continue;
    end if;

    execute format('select count(*) from public.%I where not (%s)', r.tbl, r.expr) into v_bad;
    if v_bad > 0 then
      raise exception 'Constraint % tidak bisa dibuat: % baris di % melanggar (%). Perbaiki data dulu.',
        r.cname, v_bad, r.tbl, r.expr;
    end if;

    execute format('alter table public.%I add constraint %I check (%s)', r.tbl, r.cname, r.expr);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 9. Nama kategori unik case-insensitive per family. Duplikat existing
--    dideteksi dulu; tidak ada rename/merge otomatis. Unique 001
--    (family_id, name) dibiarkan, tidak merugikan. sort_order sengaja
--    tidak dibuat unik.
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  v_dups text;
begin
  foreach t in array array['recipe_categories','exercise_categories']
  loop
    execute format(
      'select string_agg(family_id::text || '' / '' || name || '' x'' || n, ''; '') from (select family_id, lower(name) as name, count(*) as n from public.%I group by family_id, lower(name) having count(*) > 1) d',
      t
    ) into v_dups;

    if v_dups is not null then
      raise exception 'Nama kategori duplikat (case-insensitive) di %: %. Ganti nama atau gabungkan, lalu jalankan ulang.',
        t, v_dups;
    end if;

    execute format(
      'create unique index if not exists %I on public.%I (family_id, lower(name))',
      t || '_family_lower_name_uq', t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 10. Privilege. anon tidak punya keperluan apa pun di schema public.
--     Fungsi trigger tidak perlu bisa dipanggil klien (hak EXECUTE tidak
--     diperiksa saat trigger berjalan). is_family_owner tetap untuk
--     authenticated karena dievaluasi dalam policy atas nama pemanggil.
--     Default privilege diubah agar tabel/fungsi baru (migration 003+)
--     tidak otomatis terbuka ke anon; berlaku untuk objek yang dibuat
--     role yang menjalankan SQL Editor (postgres).
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke execute on function public.is_family_owner(uuid) from anon;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.set_child_family_id() from public, anon, authenticated;
revoke all on function public.prevent_family_id_change() from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon;

-- ---------------------------------------------------------------------
-- 11. Policy families: select/update untuk owner, insert hanya untuk
--     diri sendiri, TANPA delete dari klien (hapus family hanya lewat
--     Dashboard). Tanpa policy delete, RLS sudah menolak; hak DELETE
--     juga dicabut sebagai lapisan kedua.
-- ---------------------------------------------------------------------
drop policy if exists families_owner_all on public.families;
drop policy if exists families_select_own on public.families;
drop policy if exists families_insert_own on public.families;
drop policy if exists families_update_own on public.families;

create policy families_select_own on public.families
  for select to authenticated
  using (owner_user_id = (select auth.uid()));

create policy families_insert_own on public.families
  for insert to authenticated
  with check (owner_user_id = (select auth.uid()));

create policy families_update_own on public.families
  for update to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));

revoke delete on public.families from authenticated;

-- ---------------------------------------------------------------------
-- 12. Setup household atomik: setiap family baru otomatis mendapat baris
--     app_settings default dalam transaksi insert yang sama, sehingga
--     klien tidak perlu insert kedua yang bisa gagal setengah jalan.
--     SECURITY DEFINER (search_path kosong) karena insert ke app_settings
--     harus lolos RLS walau dipicu dari sisi klien; hanya menulis baris
--     untuk new.id. Family existing tanpa app_settings di-backfill.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_family()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.app_settings (family_id)
  values (new.id)
  on conflict (family_id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_family() from public, anon, authenticated;

drop trigger if exists trg_families_create_settings on public.families;
create trigger trg_families_create_settings
  after insert on public.families
  for each row execute function public.handle_new_family();

insert into public.app_settings (family_id)
select f.id
from public.families f
where not exists (select 1 from public.app_settings s where s.family_id = f.id);

-- ---------------------------------------------------------------------
-- 13. Catat migration.
-- ---------------------------------------------------------------------
insert into public.schema_migrations (version, description)
values ('002', 'Hardening: child family_id + composite FK, RLS, constraints, privileges')
on conflict (version) do nothing;

commit;

-- =====================================================================
-- FALLBACK untuk PostgreSQL < 15 (TIDAK dijalankan; hanya referensi).
-- "ON DELETE SET NULL (kolom)" tidak tersedia, dan composite FK dengan
-- set null biasa akan mencoba mengosongkan family_id (NOT NULL) -> gagal.
-- Pendekatan: bagian 4 hanya mengganti FK cascade/no action (aman di
-- versi lama). Untuk FK set null (recipes.category_id,
-- exercises.category_id, workout_sessions.plan_id/member_id,
-- workout_session_items.exercise_id) pertahankan FK single-column dari
-- 001 dan tambah trigger validasi family:
--
--   create function public.assert_same_family() returns trigger
--   language plpgsql set search_path = '' as $f$
--   declare v_fam uuid; v_ref uuid := (to_jsonb(new) ->> tg_argv[1])::uuid;
--   begin
--     if v_ref is null then return new; end if;
--     execute format('select family_id from public.%I where id = $1', tg_argv[0])
--       into v_fam using v_ref;
--     if v_fam is distinct from new.family_id then
--       raise exception 'Referenced % belongs to another family', tg_argv[0]
--         using errcode = '23514';
--     end if;
--     return new;
--   end $f$;
--
--   create trigger trg_recipes_ref_category before insert or update of category_id, family_id
--     on public.recipes for each row
--     execute function public.assert_same_family('recipe_categories', 'category_id');
--   -- ulangi untuk exercises(exercise_categories), workout_sessions(workout_plans/plan_id,
--   -- family_members/member_id), workout_session_items(exercises/exercise_id).
-- =====================================================================
