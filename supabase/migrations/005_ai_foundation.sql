-- =====================================================================
-- Family Apps: 005_ai_foundation
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor
--         setelah disetujui pemilik produk.
--
-- Tujuan:
--   Menyiapkan fondasi database untuk fitur AI lintas modul (Fase AI-0):
--   1. Tabel public.ai_usage_logs untuk mencatat penggunaan AI per keluarga
--      (modul, aksi, provider, model, token, latensi, status) sebagai dasar
--      audit biaya dan pembatasan kuota harian di Edge Function ai-gateway.
--   2. Index komposit (family_id, created_at desc) untuk pengecekan kuota
--      harian yang cepat.
--   3. RLS ketat berbasis is_family_owner(family_id) dengan sifat append-only
--      untuk role authenticated (SELECT dan INSERT saja; tanpa UPDATE/DELETE).
--   4. Explicit GRANT mengikuti pola 004_authenticated_table_grants.sql.
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/005_rollback.sql
-- Verifikasi: supabase/verification/005_verify.sql
-- =====================================================================

begin;

-- 0. Pastikan migration sebelumnya sudah tercatat.
do $$
begin
  if not exists (select 1 from public.schema_migrations where version = '001') then
    raise exception 'Migration 001 belum tercatat di schema_migrations. Jalankan 001 terlebih dahulu.';
  end if;

  if not exists (select 1 from public.schema_migrations where version = '002') then
    raise exception 'Migration 002 belum tercatat di schema_migrations. Jalankan 002 terlebih dahulu.';
  end if;
end $$;

-- 1. Tabel log pemakaian AI per keluarga (append-only untuk authenticated).
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  module text not null,
  action text not null,
  provider text not null default 'gemini',
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  latency_ms integer,
  status text not null default 'success',
  error_code text,
  created_at timestamptz not null default now(),
  constraint ai_usage_logs_module_not_blank check (length(trim(module)) > 0),
  constraint ai_usage_logs_action_not_blank check (length(trim(action)) > 0),
  constraint ai_usage_logs_provider_not_blank check (length(trim(provider)) > 0),
  constraint ai_usage_logs_model_not_blank check (length(trim(model)) > 0),
  constraint ai_usage_logs_input_tokens_nonnegative check (input_tokens >= 0),
  constraint ai_usage_logs_output_tokens_nonnegative check (output_tokens >= 0),
  constraint ai_usage_logs_latency_nonnegative check (latency_ms is null or latency_ms >= 0),
  constraint ai_usage_logs_status_valid check (status in ('success', 'error', 'rate_limited'))
);

-- 2. Index untuk query kuota harian dan riwayat penggunaan per keluarga.
create index if not exists idx_ai_usage_logs_family_created
  on public.ai_usage_logs (family_id, created_at desc);

-- 3. Aktifkan RLS dan buat policy append-only (SELECT & INSERT untuk pemilik keluarga).
alter table public.ai_usage_logs enable row level security;

drop policy if exists ai_usage_logs_owner_select on public.ai_usage_logs;
create policy ai_usage_logs_owner_select on public.ai_usage_logs
  for select to authenticated
  using (public.is_family_owner(family_id));

drop policy if exists ai_usage_logs_owner_insert on public.ai_usage_logs;
create policy ai_usage_logs_owner_insert on public.ai_usage_logs
  for insert to authenticated
  with check (public.is_family_owner(family_id));

-- 4. Explicit privilege grants (mengikuti 004_authenticated_table_grants.sql).
revoke all on table public.ai_usage_logs from anon, public;
grant select, insert on table public.ai_usage_logs to authenticated;
revoke update, delete on table public.ai_usage_logs from authenticated;

-- 5. Catat versi migration.
insert into public.schema_migrations (version, description)
values ('005', 'AI foundation: append-only ai_usage_logs table, index, RLS, and explicit grants')
on conflict (version) do nothing;

commit;
