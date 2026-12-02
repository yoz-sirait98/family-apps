-- Family Apps: 010_shopping_module
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor setelah disetujui pemilik produk.
--
-- Tujuan:
--   Menyiapkan backend Modul Daftar Belanja mengikuti ADR-0001, ADR-0004, dan ADR-0008:
--   1. Tabel public.shopping_lists dengan isolasi family_id dan status aktif/selesai/arsip.
--   2. Tabel public.shopping_items dengan kategori pangan & non-pangan, harga perkiraan Rupiah opsional,
--      penugasan anggota keluarga, tautan resep asal, dan penanda restocked_at ke stok kulkas.
--   3. RPC atomik create_shopping_list_with_items dan restock_shopping_items_to_pantry (SECURITY INVOKER).
--   4. Index pencarian, trigger updated_at, set_child_family_id, family_id immutable, RLS, dan GRANT eksplisit.
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/010_rollback.sql
-- Verifikasi: supabase/verification/010_verify.sql

begin;

do $$
begin
  if current_setting('server_version_num')::int < 150000 then
    raise exception 'Migration 010 membutuhkan PostgreSQL 15+ (ditemukan %).', current_setting('server_version');
  end if;

  if not exists (select 1 from public.schema_migrations where version = '001') then
    raise exception 'Migration 001 belum tercatat di schema_migrations. Jalankan 001 terlebih dahulu.';
  end if;

  if not exists (select 1 from public.schema_migrations where version = '002') then
    raise exception 'Migration 002 belum tercatat di schema_migrations. Jalankan 002 terlebih dahulu.';
  end if;

  if not exists (select 1 from public.schema_migrations where version = '006') then
    raise exception 'Migration 006 belum tercatat di schema_migrations. Jalankan 006 terlebih dahulu.';
  end if;
end $$;

create table if not exists public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  title text not null,
  store_name text,
  planned_for date,
  status text not null default 'active',
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_lists_family_id_id_key unique (family_id, id),
  constraint shopping_lists_title_not_blank check (length(trim(title)) > 0),
  constraint shopping_lists_status_valid check (
    status in ('active', 'completed', 'archived')
  ),
  constraint shopping_lists_completed_consistency check (
    (status = 'completed' and completed_at is not null)
    or (status = 'active' and completed_at is null)
    or status = 'archived'
  )
);

create index if not exists idx_shopping_lists_family_status_date
  on public.shopping_lists (family_id, status, planned_for asc nulls last, created_at desc);

drop trigger if exists trg_shopping_lists_updated_at on public.shopping_lists;
create trigger trg_shopping_lists_updated_at
  before update on public.shopping_lists
  for each row execute function public.set_updated_at();

drop trigger if exists trg_shopping_lists_family_id_immutable on public.shopping_lists;
create trigger trg_shopping_lists_family_id_immutable
  before update on public.shopping_lists
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.shopping_lists enable row level security;

drop policy if exists shopping_lists_owner_all on public.shopping_lists;
create policy shopping_lists_owner_all on public.shopping_lists
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.shopping_lists from anon, public;
grant select, insert, update, delete on table public.shopping_lists to authenticated;

create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  list_id uuid not null,
  name text not null,
  category text not null default 'lainnya',
  quantity numeric(12, 3),
  unit text,
  estimated_price bigint,
  assigned_member_id uuid,
  source_recipe_id uuid,
  is_checked boolean not null default false,
  checked_at timestamptz,
  restocked_at timestamptz,
  notes text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_items_name_not_blank check (length(trim(name)) > 0),
  constraint shopping_items_category_valid check (
    category in (
      'sayur',
      'buah',
      'protein',
      'dairy',
      'bumbu',
      'kering',
      'minuman',
      'rumah_tangga',
      'kesehatan',
      'lainnya'
    )
  ),
  constraint shopping_items_quantity_positive check (quantity is null or quantity > 0),
  constraint shopping_items_price_positive check (
    estimated_price is null or (estimated_price > 0 and estimated_price <= 1000000000)
  ),
  constraint shopping_items_checked_consistency check (
    (is_checked = true and checked_at is not null)
    or (is_checked = false and checked_at is null)
  ),
  constraint shopping_items_list_family_fkey
    foreign key (family_id, list_id)
    references public.shopping_lists (family_id, id)
    on delete cascade,
  constraint shopping_items_member_family_fkey
    foreign key (family_id, assigned_member_id)
    references public.family_members (family_id, id)
    on delete set null (assigned_member_id),
  constraint shopping_items_recipe_family_fkey
    foreign key (family_id, source_recipe_id)
    references public.recipes (family_id, id)
    on delete set null (source_recipe_id)
);

create index if not exists idx_shopping_items_list_checked_sort
  on public.shopping_items (list_id, is_checked, sort_order asc, created_at asc);

create index if not exists idx_shopping_items_family
  on public.shopping_items (family_id);

create index if not exists idx_shopping_items_assigned_member
  on public.shopping_items (assigned_member_id);

create index if not exists idx_shopping_items_source_recipe
  on public.shopping_items (source_recipe_id);

drop trigger if exists trg_shopping_items_set_family_id on public.shopping_items;
create trigger trg_shopping_items_set_family_id
  before insert on public.shopping_items
  for each row execute function public.set_child_family_id('shopping_lists', 'list_id');

drop trigger if exists trg_shopping_items_updated_at on public.shopping_items;
create trigger trg_shopping_items_updated_at
  before update on public.shopping_items
  for each row execute function public.set_updated_at();

drop trigger if exists trg_shopping_items_family_id_immutable on public.shopping_items;
create trigger trg_shopping_items_family_id_immutable
  before update on public.shopping_items
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.shopping_items enable row level security;

drop policy if exists shopping_items_owner_all on public.shopping_items;
create policy shopping_items_owner_all on public.shopping_items
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.shopping_items from anon, public;
grant select, insert, update, delete on table public.shopping_items to authenticated;

-- Pembuatan daftar belanja baru sekaligus barang awalnya dalam satu transaksi (misalnya ekspor dari resep).
create or replace function public.create_shopping_list_with_items(
  p_family_id uuid,
  p_title text,
  p_store_name text default null,
  p_planned_for date default null,
  p_notes text default null,
  p_items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_list_id uuid;
  v_title text;
  v_item_count integer;
  v_elem record;
  v_item_name text;
  v_category text;
  v_qty numeric(12, 3);
  v_price bigint;
  v_member_id uuid;
  v_recipe_id uuid;
begin
  if p_family_id is null then
    raise exception 'family_id wajib diisi'
      using errcode = '23514';
  end if;

  if not public.is_family_owner(p_family_id) then
    raise exception 'Anda tidak memiliki akses ke keluarga ini'
      using errcode = '42501';
  end if;

  v_title := pg_catalog.btrim(coalesce(p_title, ''));
  if v_title = '' then
    raise exception 'Nama daftar belanja wajib diisi'
      using errcode = '23514';
  end if;

  if p_items is not null and pg_catalog.jsonb_typeof(p_items) <> 'array' then
    raise exception 'Daftar barang harus berupa array JSON'
      using errcode = '22023';
  end if;

  v_item_count := case when p_items is null then 0 else pg_catalog.jsonb_array_length(p_items) end;
  if v_item_count > 200 then
    raise exception 'Maksimal 200 barang dalam satu pengiriman'
      using errcode = '23514';
  end if;

  insert into public.shopping_lists (
    family_id,
    title,
    store_name,
    planned_for,
    notes
  )
  values (
    p_family_id,
    v_title,
    nullif(pg_catalog.btrim(p_store_name), ''),
    p_planned_for,
    nullif(pg_catalog.btrim(p_notes), '')
  )
  returning id into v_list_id;

  if v_item_count > 0 then
    for v_elem in
      select val, (ord - 1)::integer as sort_idx
      from pg_catalog.jsonb_array_elements(p_items) with ordinality as t(val, ord)
    loop
      v_item_name := pg_catalog.btrim(coalesce(v_elem.val ->> 'name', ''));
      if v_item_name = '' then
        raise exception 'Nama barang belanja tidak boleh kosong'
          using errcode = '23514';
      end if;

      v_category := coalesce(nullif(pg_catalog.btrim(v_elem.val ->> 'category'), ''), 'lainnya');
      v_qty := case
        when v_elem.val -> 'quantity' is null or pg_catalog.jsonb_typeof(v_elem.val -> 'quantity') = 'null'
          or pg_catalog.btrim(v_elem.val ->> 'quantity') = '' then null
        else (v_elem.val ->> 'quantity')::numeric(12, 3)
      end;
      v_price := case
        when v_elem.val -> 'estimatedPrice' is null or pg_catalog.jsonb_typeof(v_elem.val -> 'estimatedPrice') = 'null'
          or pg_catalog.btrim(v_elem.val ->> 'estimatedPrice') = '' then null
        else (v_elem.val ->> 'estimatedPrice')::bigint
      end;
      v_member_id := nullif(pg_catalog.btrim(v_elem.val ->> 'assignedMemberId'), '')::uuid;
      v_recipe_id := nullif(pg_catalog.btrim(v_elem.val ->> 'sourceRecipeId'), '')::uuid;

      insert into public.shopping_items (
        family_id,
        list_id,
        name,
        category,
        quantity,
        unit,
        estimated_price,
        assigned_member_id,
        source_recipe_id,
        notes,
        sort_order
      )
      values (
        p_family_id,
        v_list_id,
        v_item_name,
        v_category,
        v_qty,
        nullif(pg_catalog.btrim(v_elem.val ->> 'unit'), ''),
        v_price,
        v_member_id,
        v_recipe_id,
        nullif(pg_catalog.btrim(v_elem.val ->> 'notes'), ''),
        v_elem.sort_idx
      );
    end loop;
  end if;

  return v_list_id;
end;
$$;

revoke all on function public.create_shopping_list_with_items(uuid, text, text, date, text, jsonb) from public, anon;
grant execute on function public.create_shopping_list_with_items(uuid, text, text, date, text, jsonb) to authenticated;

-- Pemindahan barang belanja yang sudah dibeli ke stok kulkas secara atomik dan idempoten.
-- Baris yang sudah memiliki restocked_at dilewati agar pengulangan tidak menggandakan stok.
create or replace function public.restock_shopping_items_to_pantry(
  p_list_id uuid,
  p_entries jsonb default '[]'::jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_family_id uuid;
  v_entry_count integer;
  v_elem jsonb;
  v_item_id uuid;
  v_item record;
  v_location text;
  v_pantry_category text;
  v_expires_at date;
  v_inserted integer := 0;
begin
  if p_list_id is null then
    raise exception 'list_id wajib diisi'
      using errcode = '23514';
  end if;

  select family_id into v_family_id
  from public.shopping_lists
  where id = p_list_id;

  if v_family_id is null then
    raise exception 'Daftar belanja tidak ditemukan atau bukan milik keluarga ini'
      using errcode = 'P0002';
  end if;

  if not public.is_family_owner(v_family_id) then
    raise exception 'Anda tidak memiliki akses ke keluarga ini'
      using errcode = '42501';
  end if;

  if p_entries is null or pg_catalog.jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Daftar barang restock harus berupa array JSON'
      using errcode = '22023';
  end if;

  v_entry_count := pg_catalog.jsonb_array_length(p_entries);
  if v_entry_count = 0 then
    return 0;
  end if;
  if v_entry_count > 200 then
    raise exception 'Maksimal 200 barang dalam satu pemindahan ke kulkas'
      using errcode = '23514';
  end if;

  for v_elem in
    select val from pg_catalog.jsonb_array_elements(p_entries) as t(val)
  loop
    v_item_id := nullif(pg_catalog.btrim(v_elem ->> 'shoppingItemId'), '')::uuid;
    if v_item_id is null then
      continue;
    end if;

    select *
    into v_item
    from public.shopping_items
    where id = v_item_id
      and list_id = p_list_id
      and family_id = v_family_id
    for update;

    if v_item.id is null or v_item.restocked_at is not null then
      continue;
    end if;

    v_location := coalesce(nullif(pg_catalog.btrim(v_elem ->> 'storageLocation'), ''), 'fridge');
    if v_location not in ('fridge', 'freezer', 'pantry') then
      raise exception 'Lokasi penyimpanan kulkas tidak valid'
        using errcode = '23514';
    end if;

    v_pantry_category := coalesce(nullif(pg_catalog.btrim(v_elem ->> 'category'), ''), v_item.category);
    if v_pantry_category not in ('sayur', 'buah', 'protein', 'dairy', 'bumbu', 'kering', 'minuman', 'lainnya') then
      v_pantry_category := 'lainnya';
    end if;

    v_expires_at := nullif(pg_catalog.btrim(v_elem ->> 'expiresAt'), '')::date;

    insert into public.pantry_items (
      family_id,
      name,
      category,
      storage_location,
      quantity,
      unit,
      purchased_at,
      expires_at,
      expiry_source,
      condition,
      status,
      notes
    )
    values (
      v_family_id,
      v_item.name,
      v_pantry_category,
      v_location,
      v_item.quantity,
      v_item.unit,
      pg_catalog.current_date,
      v_expires_at,
      'manual',
      'fresh',
      'available',
      v_item.notes
    );

    update public.shopping_items
    set is_checked = true,
        checked_at = coalesce(checked_at, pg_catalog.now()),
        restocked_at = pg_catalog.now()
    where id = v_item.id
      and family_id = v_family_id;

    v_inserted := v_inserted + 1;
  end loop;

  return v_inserted;
end;
$$;

revoke all on function public.restock_shopping_items_to_pantry(uuid, jsonb) from public, anon;
grant execute on function public.restock_shopping_items_to_pantry(uuid, jsonb) to authenticated;

insert into public.schema_migrations (version, description)
values ('010', 'Shopping module: shopping_lists, shopping_items, atomic restock/create RPCs, RLS, and grants')
on conflict (version) do nothing;

commit;
