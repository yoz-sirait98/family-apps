-- =====================================================================
-- Family Apps: 012_makeup_module
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor
--         setelah disetujui pemilik produk.
--
-- Tujuan:
--   Menyiapkan backend Modul Koleksi & Batas Pakai Makeup (PAO & EXP):
--   1. Tabel public.makeup_items dengan isolasi family_id + composite FK
--      opsional ke family_members(family_id, id) (ADR-0001).
--   2. Dukungan dua jenis batas pakai: tanggal kedaluwarsa kemasan (expires_at)
--      dan Period After Opening (pao_months + opened_at).
--   3. Bucket privat "makeup-images" beserta policy RLS pada storage.objects
--      menggunakan public.can_access_family_storage(name) (ADR-0002).
--   4. Index, trigger updated_at, family_id immutable, RLS is_family_owner,
--      dan GRANT eksplisit untuk role authenticated.
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/012_rollback.sql
-- Verifikasi: supabase/verification/012_verify.sql
-- =====================================================================

begin;

-- 0. Prasyarat: PostgreSQL 15+ dan migration 001, 002, 003 sudah tercatat.
do $$
begin
  if current_setting('server_version_num')::int < 150000 then
    raise exception 'Migration 012 membutuhkan PostgreSQL 15+ (ditemukan %).', current_setting('server_version');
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

-- 1. Tabel produk makeup & skincare keluarga.
create table if not exists public.makeup_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid,
  brand text not null,
  product_name text not null,
  shade text,
  category text not null default 'other',
  pao_months smallint,
  opened_at date,
  expires_at date,
  batch_code text,
  photo_path text,
  source_mode text not null default 'manual',
  status text not null default 'active',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint makeup_items_family_id_id_key unique (family_id, id),
  constraint makeup_items_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete set null (member_id),
  constraint makeup_items_brand_length check (length(trim(brand)) between 1 and 120),
  constraint makeup_items_product_name_length check (length(trim(product_name)) between 1 and 180),
  constraint makeup_items_shade_length check (
    shade is null or length(trim(shade)) between 1 and 120
  ),
  constraint makeup_items_category_valid check (
    category in ('face', 'lip', 'eye', 'cheek', 'skincare', 'sunscreen', 'fragrance', 'tool', 'other')
  ),
  constraint makeup_items_pao_months_valid check (
    pao_months is null or pao_months between 1 and 120
  ),
  constraint makeup_items_batch_code_length check (
    batch_code is null or length(trim(batch_code)) between 1 and 60
  ),
  constraint makeup_items_source_mode_valid check (
    source_mode in ('manual', 'ai_ocr')
  ),
  constraint makeup_items_status_valid check (
    status in ('active', 'finished', 'discarded')
  ),
  constraint makeup_items_opened_at_sane check (
    opened_at is null or opened_at >= date '1990-01-01'
  ),
  constraint makeup_items_expires_at_sane check (
    expires_at is null or expires_at >= date '1990-01-01'
  ),
  constraint makeup_items_photo_family_path check (
    photo_path is null or (
      position('..' in photo_path) = 0
      and position('\' in photo_path) = 0
      and position('//' in photo_path) = 0
      and split_part(photo_path, '/', 1) = family_id::text
      and split_part(photo_path, '/', 2) <> ''
    )
  )
);

-- 2. Index untuk daftar produk aktif dan filter per anggota keluarga.
create index if not exists idx_makeup_items_family_status_created
  on public.makeup_items (family_id, status, created_at desc);

create index if not exists idx_makeup_items_family_member
  on public.makeup_items (family_id, member_id);

-- 3. Trigger updated_at dan family_id immutable.
drop trigger if exists trg_makeup_items_updated_at on public.makeup_items;
create trigger trg_makeup_items_updated_at
  before update on public.makeup_items
  for each row execute function public.set_updated_at();

drop trigger if exists trg_makeup_items_family_id_immutable on public.makeup_items;
create trigger trg_makeup_items_family_id_immutable
  before update on public.makeup_items
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

-- 4. RLS & GRANT eksplisit.
alter table public.makeup_items enable row level security;

drop policy if exists makeup_items_owner_all on public.makeup_items;
create policy makeup_items_owner_all on public.makeup_items
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.makeup_items from anon, public;
grant select, insert, update, delete on table public.makeup_items to authenticated;

-- 5. Bucket privat makeup-images dan policy RLS pada storage.objects (ADR-0002).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'makeup-images',
  'makeup-images',
  false,
  5242880,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists makeup_images_select_own on storage.objects;
create policy makeup_images_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'makeup-images' and public.can_access_family_storage(name));

drop policy if exists makeup_images_insert_own on storage.objects;
create policy makeup_images_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'makeup-images' and public.can_access_family_storage(name));

drop policy if exists makeup_images_update_own on storage.objects;
create policy makeup_images_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'makeup-images' and public.can_access_family_storage(name))
  with check (bucket_id = 'makeup-images' and public.can_access_family_storage(name));

drop policy if exists makeup_images_delete_own on storage.objects;
create policy makeup_images_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'makeup-images' and public.can_access_family_storage(name));

-- 6. Catat versi migration.
insert into public.schema_migrations (version, description)
values ('012', 'Makeup module: makeup_items table (PAO + EXP tracking), RLS, grants, and private makeup-images bucket')
on conflict (version) do nothing;

commit;
