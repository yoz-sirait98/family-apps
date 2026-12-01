-- Pemulihan (rollback) untuk 008_cycle_module.sql
-- PERHATIAN: Menghapus tabel modul siklus akan menghapus seluruh catatan
-- haid, catatan gejala, dan pengaturan siklus keluarga.

begin;

drop function if exists public.save_cycle_day_log(
  uuid, uuid, date, text, smallint, text, text, jsonb
);

drop table if exists public.cycle_day_symptoms;
drop table if exists public.cycle_day_logs;
drop table if exists public.cycle_periods;
drop table if exists public.cycle_profiles;

delete from public.schema_migrations where version = '008';

commit;
