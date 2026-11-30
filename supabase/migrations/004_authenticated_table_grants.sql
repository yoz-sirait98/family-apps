-- =====================================================================
-- Family Apps: 004_authenticated_table_grants
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor
--         setelah disetujui pemilik produk.
--
-- Tujuan:
--   Memberikan hak akses SQL tabel secara eksplisit kepada role
--   `authenticated` pada seluruh tabel aplikasi.
--
-- Akar masalah:
--   Di PostgreSQL, Row Level Security (RLS) membatasi baris yang boleh
--   diakses, tetapi role tetap membutuhkan privilege SQL tingkat schema
--   dan tabel (GRANT). Migration 001 tidak menulis GRANT eksplisit dan
--   mengandalkan default privileges Supabase. Jika default privileges
--   tidak aktif, PostgREST mengembalikan error 42501
--   ("permission denied for table families") meski user sudah login.
--
-- Keamanan:
--   * Seluruh 14 tabel tetap dilindungi RLS (aktif sejak 001/002).
--   * Role `anon` tetap dicabut aksesnya (tidak diberi GRANT apa pun).
--   * `public.families` hanya diberi SELECT, INSERT, UPDATE (tanpa DELETE
--     dari klien, sesuai 002_hardening.sql).
--   * `public.schema_migrations` tetap tertutup untuk `anon` dan
--     `authenticated`.
--   * Non-destruktif dan aman dijalankan ulang (idempotent).
--
-- Rollback (jika diperlukan):
--   revoke select, insert, update on public.families from authenticated;
--   revoke select, insert, update, delete on
--     public.family_members, public.app_settings,
--     public.recipe_categories, public.recipes,
--     public.recipe_ingredients, public.recipe_steps,
--     public.exercise_categories, public.exercises,
--     public.workout_plans, public.workout_plan_items,
--     public.workout_sessions, public.workout_session_items
--     from authenticated;
--   delete from public.schema_migrations where version = '004';
-- =====================================================================

begin;

-- 1. Pastikan role authenticated dapat mengakses schema public.
grant usage on schema public to authenticated;

-- 2. Tabel families: tanpa DELETE dari klien (sesuai hardening 002).
grant select, insert, update on table public.families to authenticated;
revoke delete on table public.families from authenticated;

-- 3. Seluruh tabel data keluarga lainnya (tetap dibatasi oleh RLS).
grant select, insert, update, delete on table
  public.family_members,
  public.app_settings,
  public.recipe_categories,
  public.recipes,
  public.recipe_ingredients,
  public.recipe_steps,
  public.exercise_categories,
  public.exercises,
  public.workout_plans,
  public.workout_plan_items,
  public.workout_sessions,
  public.workout_session_items
to authenticated;

-- 4. Pastikan schema_migrations dan anon tetap tertutup.
revoke all on table public.schema_migrations from anon, authenticated;
revoke all on all tables in schema public from anon;

-- 5. Catat migration.
insert into public.schema_migrations (version, description)
values ('004', 'Explicit table grants for authenticated role (RLS remains enforced)')
on conflict (version) do nothing;

commit;
