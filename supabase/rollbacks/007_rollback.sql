-- Pemulihan (rollback) untuk 007_workout_module.sql
-- Catatan: bucket "exercise-media" sengaja TIDAK dihapus otomatis bila sudah
-- berisi file milik keluarga agar tidak menghilangkan data secara tidak sengaja.

begin;

drop function if exists public.save_workout_plan(
  uuid, uuid, uuid, text, text, text, integer, boolean, jsonb
);

drop table if exists public.workout_session_sets;

alter table public.workout_session_items
  drop constraint if exists workout_session_items_family_id_id_key;

drop index if exists public.idx_workout_sessions_schedule_occurrence_uq;
drop index if exists public.idx_workout_sessions_schedule;

alter table public.workout_sessions
  drop constraint if exists workout_sessions_schedule_family_fkey;
alter table public.workout_sessions
  drop column if exists schedule_id;

drop table if exists public.workout_schedules;

alter table public.workout_plan_items
  drop constraint if exists workout_plan_items_target_weight_nonnegative;
alter table public.workout_plan_items
  drop column if exists target_weight_kg;

drop index if exists public.idx_workout_plans_member;
alter table public.workout_plans
  drop constraint if exists workout_plans_member_family_fkey;
alter table public.workout_plans
  drop column if exists member_id;

drop index if exists public.idx_exercises_family_active_name;
alter table public.exercises
  drop constraint if exists exercises_media_family_path;
alter table public.exercises
  drop constraint if exists exercises_type_valid;
alter table public.exercises
  drop column if exists exercise_type;

drop policy if exists exercise_media_select_own on storage.objects;
drop policy if exists exercise_media_insert_own on storage.objects;
drop policy if exists exercise_media_update_own on storage.objects;
drop policy if exists exercise_media_delete_own on storage.objects;

delete from storage.buckets b
where b.id = 'exercise-media'
  and not exists (select 1 from storage.objects o where o.bucket_id = b.id);

delete from public.schema_migrations where version = '007';

commit;
