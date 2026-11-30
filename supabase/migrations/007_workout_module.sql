-- =====================================================================
-- Family Apps: 007_workout_module
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor
--         setelah disetujui pemilik produk.
--
-- Tujuan:
--   Menyiapkan skema backend Modul Workout (Fase 3A & 3B) sesuai ADR-0001,
--   ADR-0002, ADR-0004, dan ADR-0005 di atas migration 001–004:
--   1. Bucket privat "exercise-media" beserta policy RLS pada storage.objects
--      untuk role authenticated (ADR-0002).
--   2. Tipe gerakan (`exercises.exercise_type`) dan constraint path media.
--   3. Target beban di plan item (`workout_plan_items.target_weight_kg`) serta
--      relasi anggota keluarga di plan (`workout_plans.member_id`).
--   4. Template jadwal mingguan (`public.workout_schedules`) dan tautan
--      `workout_sessions.schedule_id` dengan unique parsial per kemunculan.
--   5. Pencatatan sesi per set (`public.workout_session_sets`) dengan
--      composite FK ke `workout_session_items`.
--   6. Fungsi RPC atomik `public.save_workout_plan(...)` (SECURITY INVOKER).
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/007_rollback.sql
-- Verifikasi: supabase/verification/007_verify.sql
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 0. Prasyarat versi PostgreSQL 15+ dan migration sebelumnya.
-- ---------------------------------------------------------------------
do $$
begin
  if current_setting('server_version_num')::int < 150000 then
    raise exception
      '007 membutuhkan PostgreSQL 15+ (found %).',
      current_setting('server_version');
  end if;

  if not exists (select 1 from public.schema_migrations where version = '001') then
    raise exception 'Migration 001 belum tercatat di schema_migrations. Jalankan 001 terlebih dahulu.';
  end if;

  if not exists (select 1 from public.schema_migrations where version = '002') then
    raise exception 'Migration 002 belum tercatat di schema_migrations. Jalankan 002 terlebih dahulu.';
  end if;

  if not exists (select 1 from public.schema_migrations where version = '003') then
    raise exception 'Migration 003 belum tercatat di schema_migrations. Jalankan 003 terlebih dahulu.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. Bucket privat exercise-media dan policy RLS pada storage.objects (ADR-0002).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exercise-media',
  'exercise-media',
  false,
  5242880,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists exercise_media_select_own on storage.objects;
create policy exercise_media_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'exercise-media' and public.can_access_family_storage(name));

drop policy if exists exercise_media_insert_own on storage.objects;
create policy exercise_media_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'exercise-media' and public.can_access_family_storage(name));

drop policy if exists exercise_media_update_own on storage.objects;
create policy exercise_media_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'exercise-media' and public.can_access_family_storage(name))
  with check (bucket_id = 'exercise-media' and public.can_access_family_storage(name));

drop policy if exists exercise_media_delete_own on storage.objects;
create policy exercise_media_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'exercise-media' and public.can_access_family_storage(name));

-- ---------------------------------------------------------------------
-- 2. Pembaruan tabel exercises: exercise_type & constraint media_path.
-- ---------------------------------------------------------------------
alter table public.exercises
  add column if not exists exercise_type text not null default 'reps_weight';

do $$
declare
  v_bad_media bigint;
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercises'::regclass
      and conname = 'exercises_type_valid'
  ) then
    alter table public.exercises
      add constraint exercises_type_valid
      check (exercise_type in ('reps_weight', 'reps_only', 'duration'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.exercises'::regclass
      and conname = 'exercises_media_family_path'
  ) then
    select count(*) into v_bad_media
    from public.exercises
    where media_path is not null
      and (
        position('..' in media_path) > 0
        or position('\' in media_path) > 0
        or position('//' in media_path) > 0
        or split_part(media_path, '/', 1) <> family_id::text
        or split_part(media_path, '/', 2) = ''
      );

    if v_bad_media > 0 then
      raise exception 'Constraint exercises_media_family_path gagal: % baris memiliki media_path di luar folder family.', v_bad_media;
    end if;

    alter table public.exercises
      add constraint exercises_media_family_path
      check (
        media_path is null or (
          position('..' in media_path) = 0
          and position('\' in media_path) = 0
          and position('//' in media_path) = 0
          and split_part(media_path, '/', 1) = family_id::text
          and split_part(media_path, '/', 2) <> ''
        )
      );
  end if;
end $$;

create index if not exists idx_exercises_family_active_name
  on public.exercises (family_id, is_archived, name);

-- ---------------------------------------------------------------------
-- 3. Pembaruan workout_plans (member_id) & workout_plan_items (target_weight_kg).
-- ---------------------------------------------------------------------
alter table public.workout_plans
  add column if not exists member_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.workout_plans'::regclass
      and conname = 'workout_plans_member_family_fkey'
  ) then
    alter table public.workout_plans
      add constraint workout_plans_member_family_fkey
      foreign key (family_id, member_id)
      references public.family_members (family_id, id)
      on delete set null (member_id);
  end if;
end $$;

create index if not exists idx_workout_plans_member
  on public.workout_plans (member_id);

alter table public.workout_plan_items
  add column if not exists target_weight_kg numeric(8,2);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.workout_plan_items'::regclass
      and conname = 'workout_plan_items_target_weight_nonnegative'
  ) then
    alter table public.workout_plan_items
      add constraint workout_plan_items_target_weight_nonnegative
      check (target_weight_kg is null or target_weight_kg >= 0);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 4. Tabel template jadwal mingguan: public.workout_schedules (ADR-0005).
--    weekday: 1 = Senin .. 7 = Minggu (ISO 8601).
-- ---------------------------------------------------------------------
create table if not exists public.workout_schedules (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  plan_id uuid not null,
  member_id uuid,
  weekday smallint not null,
  start_time time,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_schedules_family_id_id_key unique (family_id, id),
  constraint workout_schedules_weekday_valid check (weekday between 1 and 7),
  constraint workout_schedules_plan_family_fkey
    foreign key (family_id, plan_id)
    references public.workout_plans (family_id, id)
    on delete cascade,
  constraint workout_schedules_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete set null (member_id)
);

create index if not exists idx_workout_schedules_family_active
  on public.workout_schedules (family_id, is_active, weekday);
create index if not exists idx_workout_schedules_plan
  on public.workout_schedules (plan_id);
create index if not exists idx_workout_schedules_member
  on public.workout_schedules (member_id);

drop trigger if exists trg_workout_schedules_updated_at on public.workout_schedules;
create trigger trg_workout_schedules_updated_at
  before update on public.workout_schedules
  for each row execute function public.set_updated_at();

drop trigger if exists trg_workout_schedules_family_id_immutable on public.workout_schedules;
create trigger trg_workout_schedules_family_id_immutable
  before update on public.workout_schedules
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.workout_schedules enable row level security;

drop policy if exists workout_schedules_owner_all on public.workout_schedules;
create policy workout_schedules_owner_all on public.workout_schedules
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

grant select, insert, update, delete on table public.workout_schedules to authenticated;
revoke all on table public.workout_schedules from anon;

-- ---------------------------------------------------------------------
-- 5. Tautan workout_sessions.schedule_id + unique parsial per kemunculan.
-- ---------------------------------------------------------------------
alter table public.workout_sessions
  add column if not exists schedule_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.workout_sessions'::regclass
      and conname = 'workout_sessions_schedule_family_fkey'
  ) then
    alter table public.workout_sessions
      add constraint workout_sessions_schedule_family_fkey
      foreign key (family_id, schedule_id)
      references public.workout_schedules (family_id, id)
      on delete set null (schedule_id);
  end if;
end $$;

create index if not exists idx_workout_sessions_schedule
  on public.workout_sessions (schedule_id);

create unique index if not exists idx_workout_sessions_schedule_occurrence_uq
  on public.workout_sessions (schedule_id, scheduled_at)
  where schedule_id is not null and scheduled_at is not null;

-- ---------------------------------------------------------------------
-- 6. Pencatatan sesi per set: public.workout_session_sets (ADR-0005).
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.workout_session_items'::regclass
      and conname = 'workout_session_items_family_id_id_key'
  ) then
    alter table public.workout_session_items
      add constraint workout_session_items_family_id_id_key
      unique (family_id, id);
  end if;
end $$;

create table if not exists public.workout_session_sets (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  session_item_id uuid not null,
  set_number integer not null,
  reps integer,
  weight_kg numeric(8,2),
  duration_seconds integer,
  notes text,
  created_at timestamptz not null default now(),
  constraint workout_session_sets_item_set_unique unique (session_item_id, set_number),
  constraint workout_session_sets_number_positive check (set_number > 0),
  constraint workout_session_sets_reps_nonnegative check (reps is null or reps >= 0),
  constraint workout_session_sets_weight_nonnegative check (weight_kg is null or weight_kg >= 0),
  constraint workout_session_sets_duration_nonnegative check (duration_seconds is null or duration_seconds >= 0),
  constraint workout_session_sets_item_family_fkey
    foreign key (family_id, session_item_id)
    references public.workout_session_items (family_id, id)
    on delete cascade
);

create index if not exists idx_workout_session_sets_family
  on public.workout_session_sets (family_id);
create index if not exists idx_workout_session_sets_item
  on public.workout_session_sets (session_item_id);

drop trigger if exists trg_workout_session_sets_set_family_id on public.workout_session_sets;
create trigger trg_workout_session_sets_set_family_id
  before insert on public.workout_session_sets
  for each row execute function public.set_child_family_id('workout_session_items', 'session_item_id');

drop trigger if exists trg_workout_session_sets_family_id_immutable on public.workout_session_sets;
create trigger trg_workout_session_sets_family_id_immutable
  before update on public.workout_session_sets
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.workout_session_sets enable row level security;

drop policy if exists workout_session_sets_owner_all on public.workout_session_sets;
create policy workout_session_sets_owner_all on public.workout_session_sets
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

grant select, insert, update, delete on table public.workout_session_sets to authenticated;
revoke all on table public.workout_session_sets from anon;

-- ---------------------------------------------------------------------
-- 7. Fungsi RPC atomik save_workout_plan(...) (SECURITY INVOKER, ADR-0004).
-- ---------------------------------------------------------------------
create or replace function public.save_workout_plan(
  p_family_id uuid,
  p_plan_id uuid default null,
  p_member_id uuid default null,
  p_name text default '',
  p_description text default null,
  p_goal text default null,
  p_estimated_duration_minutes integer default null,
  p_is_active boolean default true,
  p_items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_plan_id uuid;
  v_name text;
  v_item_count integer;
  v_elem record;
  v_exercise_id_raw text;
  v_exercise_id uuid;
  v_sets_raw text;
  v_reps_raw text;
  v_duration_raw text;
  v_rest_raw text;
  v_weight_raw text;
begin
  if p_family_id is null then
    raise exception 'family_id wajib diisi'
      using errcode = '23514';
  end if;

  if not public.is_family_owner(p_family_id) then
    raise exception 'Anda tidak memiliki akses ke keluarga ini'
      using errcode = '42501';
  end if;

  v_name := pg_catalog.btrim(coalesce(p_name, ''));
  if v_name = '' then
    raise exception 'Nama program latihan wajib diisi'
      using errcode = '23514';
  end if;

  if p_estimated_duration_minutes is not null and p_estimated_duration_minutes < 0 then
    raise exception 'Estimasi durasi latihan tidak boleh negatif'
      using errcode = '23514';
  end if;

  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array' then
    raise exception 'Daftar gerakan program harus berupa array JSON'
      using errcode = '22023';
  end if;

  v_item_count := pg_catalog.jsonb_array_length(p_items);
  if v_item_count < 1 or v_item_count > 100 then
    raise exception 'Program latihan memerlukan minimal 1 dan maksimal 100 gerakan'
      using errcode = '23514';
  end if;

  if p_plan_id is null then
    insert into public.workout_plans (
      family_id,
      member_id,
      name,
      description,
      goal,
      estimated_duration_minutes,
      is_active
    )
    values (
      p_family_id,
      p_member_id,
      v_name,
      nullif(pg_catalog.btrim(p_description), ''),
      nullif(pg_catalog.btrim(p_goal), ''),
      p_estimated_duration_minutes,
      coalesce(p_is_active, true)
    )
    returning id into v_plan_id;
  else
    update public.workout_plans
    set member_id = p_member_id,
        name = v_name,
        description = nullif(pg_catalog.btrim(p_description), ''),
        goal = nullif(pg_catalog.btrim(p_goal), ''),
        estimated_duration_minutes = p_estimated_duration_minutes,
        is_active = coalesce(p_is_active, true)
    where id = p_plan_id
      and family_id = p_family_id
    returning id into v_plan_id;

    if v_plan_id is null then
      raise exception 'Program latihan tidak ditemukan atau bukan milik keluarga ini'
        using errcode = 'P0002';
    end if;

    delete from public.workout_plan_items
    where plan_id = v_plan_id
      and family_id = p_family_id;
  end if;

  for v_elem in
    select item, (ord - 1)::integer as sort_idx
    from pg_catalog.jsonb_array_elements(p_items) with ordinality as t(item, ord)
  loop
    if pg_catalog.jsonb_typeof(v_elem.item) <> 'object' then
      raise exception 'Setiap item gerakan harus berupa objek JSON'
        using errcode = '22023';
    end if;

    v_exercise_id_raw := nullif(pg_catalog.btrim(v_elem.item ->> 'exercise_id'), '');
    if v_exercise_id_raw is null then
      raise exception 'Gerakan pada urutan % wajib dipilih', v_elem.sort_idx + 1
        using errcode = '23514';
    end if;

    v_exercise_id := v_exercise_id_raw::uuid;
    v_sets_raw := nullif(pg_catalog.btrim(v_elem.item ->> 'sets_count'), '');
    v_reps_raw := nullif(pg_catalog.btrim(v_elem.item ->> 'reps_count'), '');
    v_duration_raw := nullif(pg_catalog.btrim(v_elem.item ->> 'duration_seconds'), '');
    v_rest_raw := nullif(pg_catalog.btrim(v_elem.item ->> 'rest_seconds'), '');
    v_weight_raw := nullif(pg_catalog.btrim(v_elem.item ->> 'target_weight_kg'), '');

    insert into public.workout_plan_items (
      family_id,
      plan_id,
      exercise_id,
      sort_order,
      sets_count,
      reps_count,
      duration_seconds,
      rest_seconds,
      target_weight_kg,
      notes
    )
    values (
      p_family_id,
      v_plan_id,
      v_exercise_id,
      v_elem.sort_idx,
      case when v_sets_raw is null then null else v_sets_raw::integer end,
      case when v_reps_raw is null then null else v_reps_raw::integer end,
      case when v_duration_raw is null then null else v_duration_raw::integer end,
      case when v_rest_raw is null then null else v_rest_raw::integer end,
      case when v_weight_raw is null then null else v_weight_raw::numeric(8,2) end,
      nullif(pg_catalog.btrim(v_elem.item ->> 'notes'), '')
    );
  end loop;

  return v_plan_id;
end;
$$;

revoke all on function public.save_workout_plan(
  uuid, uuid, uuid, text, text, text, integer, boolean, jsonb
) from public, anon;

grant execute on function public.save_workout_plan(
  uuid, uuid, uuid, text, text, text, integer, boolean, jsonb
) to authenticated;

-- ---------------------------------------------------------------------
-- 8. Catat versi migration.
-- ---------------------------------------------------------------------
insert into public.schema_migrations (version, description)
values ('007', 'Workout module: exercise_type, exercise-media bucket, schedules, session_sets, atomic save_workout_plan RPC')
on conflict (version) do nothing;

commit;
