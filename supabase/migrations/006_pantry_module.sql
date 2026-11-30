-- =====================================================================
-- Family Apps: 006_pantry_module
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor
--         setelah disetujui pemilik produk.
--
-- Tujuan:
--   Menyiapkan tabel Stok Kulkas & Bahan (Fase AI-1) untuk memonitor
--   bahan makanan, tanggal kadaluarsa, kondisi, dan menjadi konteks
--   bagi AI Recipe Generator:
--   1. Tabel public.pantry_items dengan isolasi family_id (ADR-0001).
--   2. Trigger updated_at menggunakan public.set_updated_at().
--   3. Index (family_id, status, expires_at asc nulls last) untuk query
--      bahan tersedia yang paling cepat kadaluarsa.
--   4. RLS is_family_owner(family_id) + explicit GRANT (pola 004).
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/006_rollback.sql
-- Verifikasi: supabase/verification/006_verify.sql
-- =====================================================================

begin;

do $$
begin
  if not exists (select 1 from public.schema_migrations where version = '001') then
    raise exception 'Migration 001 belum tercatat di schema_migrations. Jalankan 001 terlebih dahulu.';
  end if;

  if not exists (select 1 from public.schema_migrations where version = '002') then
    raise exception 'Migration 002 belum tercatat di schema_migrations. Jalankan 002 terlebih dahulu.';
  end if;
end $$;

create table if not exists public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  category text not null default 'lainnya',
  storage_location text not null default 'fridge',
  quantity numeric(12,3),
  unit text,
  purchased_at date not null default current_date,
  expires_at date,
  expiry_source text not null default 'manual',
  condition text not null default 'fresh',
  status text not null default 'available',
  storage_tip text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pantry_items_name_not_blank check (length(trim(name)) > 0),
  constraint pantry_items_category_valid check (
    category in ('sayur', 'buah', 'protein', 'dairy', 'bumbu', 'kering', 'minuman', 'lainnya')
  ),
  constraint pantry_items_location_valid check (
    storage_location in ('fridge', 'freezer', 'pantry')
  ),
  constraint pantry_items_quantity_nonnegative check (quantity is null or quantity >= 0),
  constraint pantry_items_expiry_source_valid check (
    expiry_source in ('manual', 'ai_estimated', 'package_label')
  ),
  constraint pantry_items_condition_valid check (
    condition in ('fresh', 'use_soon', 'expiring', 'spoiled')
  ),
  constraint pantry_items_status_valid check (
    status in ('available', 'consumed', 'discarded')
  )
);

create index if not exists idx_pantry_items_family_status_expiry
  on public.pantry_items (family_id, status, expires_at asc nulls last);

drop trigger if exists trg_pantry_items_updated_at on public.pantry_items;
create trigger trg_pantry_items_updated_at
  before update on public.pantry_items
  for each row execute function public.set_updated_at();

alter table public.pantry_items enable row level security;

drop policy if exists pantry_items_owner_all on public.pantry_items;
create policy pantry_items_owner_all on public.pantry_items
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.pantry_items from anon, public;
grant select, insert, update, delete on table public.pantry_items to authenticated;

insert into public.schema_migrations (version, description)
values ('006', 'Pantry module: pantry_items table, expiry index, RLS, and explicit grants')
on conflict (version) do nothing;

commit;
