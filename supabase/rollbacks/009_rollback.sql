-- Pemulihan (rollback) untuk 009_health_module.sql
-- PERHATIAN: Menghapus tabel modul kesehatan akan menghapus seluruh profil,
-- catatan imunisasi, obat, pengukuran, dan kunjungan keluarga.

begin;

drop table if exists public.health_visits;
drop table if exists public.health_measurements;
drop table if exists public.health_medications;
drop table if exists public.health_vaccinations;
drop table if exists public.health_profiles;

delete from public.schema_migrations where version = '009';

commit;
