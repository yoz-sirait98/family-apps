-- Pemulihan (rollback) untuk 005_ai_foundation.sql
-- PERHATIAN: Menghapus tabel ai_usage_logs akan menghapus riwayat log pemakaian AI.

begin;

drop policy if exists ai_usage_logs_owner_select on public.ai_usage_logs;
drop policy if exists ai_usage_logs_owner_insert on public.ai_usage_logs;

drop index if exists public.idx_ai_usage_logs_family_created;

drop table if exists public.ai_usage_logs;

delete from public.schema_migrations where version = '005';

commit;
