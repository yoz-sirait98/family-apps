-- Family Apps: 011_krl_module
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor setelah disetujui pemilik produk.
--
-- Tujuan:
--   Menyiapkan penyimpanan rute KRL tersimpan per keluarga (pasangan stasiun asal-tujuan):
--   1. Tabel public.krl_favorite_routes dengan family_id, label opsional, dan kode stasiun asal/tujuan.
--   2. Satu baris per pasangan stasiun per keluarga (unique) agar penyimpanan idempoten.
--   3. Index, trigger updated_at, family_id immutable, RLS pemilik keluarga, dan GRANT eksplisit.
--   Data jadwal dan rute KRL adalah data publik yang di-bundle di aplikasi, bukan tabel database.
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/011_rollback.sql
-- Verifikasi: supabase/verification/011_verify.sql

begin;

do $$
begin
  if current_setting('server_version_num')::int < 150000 then
    raise exception 'Migration 011 membutuhkan PostgreSQL 15+ (ditemukan %).', current_setting('server_version');
  end if;

  if not exists (select 1 from public.schema_migrations where version = '001') then
    raise exception 'Migration 001 belum tercatat di schema_migrations. Jalankan 001 terlebih dahulu.';
  end if;

  if not exists (select 1 from public.schema_migrations where version = '002') then
    raise exception 'Migration 002 belum tercatat di schema_migrations. Jalankan 002 terlebih dahulu.';
  end if;
end $$;

create table if not exists public.krl_favorite_routes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  label text,
  origin_station_id text not null,
  destination_station_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint krl_favorite_routes_family_id_id_key unique (family_id, id),
  constraint krl_favorite_routes_family_pair_key unique (family_id, origin_station_id, destination_station_id),
  constraint krl_favorite_routes_label_length check (
    label is null or length(trim(label)) between 1 and 80
  ),
  constraint krl_favorite_routes_origin_format check (origin_station_id ~ '^[A-Z0-9]{2,4}$'),
  constraint krl_favorite_routes_destination_format check (destination_station_id ~ '^[A-Z0-9]{2,4}$'),
  constraint krl_favorite_routes_pair_distinct check (origin_station_id <> destination_station_id)
);

create index if not exists idx_krl_favorite_routes_family_created
  on public.krl_favorite_routes (family_id, created_at asc);

drop trigger if exists trg_krl_favorite_routes_updated_at on public.krl_favorite_routes;
create trigger trg_krl_favorite_routes_updated_at
  before update on public.krl_favorite_routes
  for each row execute function public.set_updated_at();

drop trigger if exists trg_krl_favorite_routes_family_id_immutable on public.krl_favorite_routes;
create trigger trg_krl_favorite_routes_family_id_immutable
  before update on public.krl_favorite_routes
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.krl_favorite_routes enable row level security;

drop policy if exists krl_favorite_routes_owner_all on public.krl_favorite_routes;
create policy krl_favorite_routes_owner_all on public.krl_favorite_routes
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.krl_favorite_routes from anon, public;
grant select, insert, update, delete on table public.krl_favorite_routes to authenticated;

insert into public.schema_migrations (version, description)
values ('011', 'KRL module: krl_favorite_routes (saved route pairs per family), RLS, and grants')
on conflict (version) do nothing;

commit;
