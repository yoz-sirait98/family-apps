-- Family Apps: 003_recipes_module
-- Tujuan:
--   Menyiapkan kebutuhan backend Modul Resep (Fase 2) di atas skema 001 + 002:
--   1. Fungsi bantu can_access_family_storage(text) untuk memeriksa kepemilikan
--      path objek Storage berformat "{family_id}/..." tanpa risiko error cast UUID.
--   2. Bucket privat "recipe-images" beserta policy RLS pada storage.objects
--      khusus role authenticated (ADR-0002).
--   3. Constraint integritas path media pada recipes dan recipe_steps serta
--      index daftar resep aktif.
--   4. Fungsi RPC atomik save_recipe(...) dengan SECURITY INVOKER untuk menyimpan
--      resep beserta daftar bahan dan langkah memasak dalam satu transaksi (ADR-0004).
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/003_rollback.sql
-- Verifikasi: supabase/verification/003_verify.sql

begin;

-- 0. Pastikan migration 001 dan 002 sudah dijalankan terlebih dahulu.
do $$
begin
  if not exists (select 1 from public.schema_migrations where version = '001') then
    raise exception 'Migration 001 belum tercatat di schema_migrations. Jalankan 001 terlebih dahulu.';
  end if;

  if not exists (select 1 from public.schema_migrations where version = '002') then
    raise exception 'Migration 002 belum tercatat di schema_migrations. Jalankan 002 terlebih dahulu.';
  end if;
end $$;

-- 1. Helper validasi path objek Storage "{family_id}/{subpath}".
--    Menolak null, traversal "..", backslash, slash ganda, atau segmen pertama
--    yang bukan UUID valid sebelum memeriksa kepemilikan family.
create or replace function public.can_access_family_storage(p_object_name text)
returns boolean
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_family_segment text;
begin
  if p_object_name is null
     or pg_catalog.strpos(p_object_name, '..') > 0
     or pg_catalog.strpos(p_object_name, pg_catalog.chr(92)) > 0
     or pg_catalog.strpos(p_object_name, '//') > 0 then
    return false;
  end if;

  if p_object_name !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+' then
    return false;
  end if;

  v_family_segment := pg_catalog.split_part(p_object_name, '/', 1);
  return public.is_family_owner(v_family_segment::uuid);
end;
$$;

revoke all on function public.can_access_family_storage(text) from public, anon;
grant execute on function public.can_access_family_storage(text) to authenticated;

-- 2. Bucket privat recipe-images dan policy RLS pada storage.objects (ADR-0002).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'recipe-images',
  'recipe-images',
  false,
  5242880,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists recipe_images_select_own on storage.objects;
create policy recipe_images_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'recipe-images' and public.can_access_family_storage(name));

drop policy if exists recipe_images_insert_own on storage.objects;
create policy recipe_images_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'recipe-images' and public.can_access_family_storage(name));

drop policy if exists recipe_images_update_own on storage.objects;
create policy recipe_images_update_own on storage.objects
  for update to authenticated
  using (bucket_id = 'recipe-images' and public.can_access_family_storage(name))
  with check (bucket_id = 'recipe-images' and public.can_access_family_storage(name));

drop policy if exists recipe_images_delete_own on storage.objects;
create policy recipe_images_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'recipe-images' and public.can_access_family_storage(name));

-- 3. Constraint path gambar pada tabel resep agar selalu berada di dalam folder family yang sama,
--    serta index pengurutan resep aktif.
do $$
declare
  v_bad_recipes bigint;
  v_bad_steps bigint;
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.recipes'::regclass
      and conname = 'recipes_cover_image_family_path'
  ) then
    select count(*) into v_bad_recipes
    from public.recipes
    where cover_image_path is not null
      and (
        position('..' in cover_image_path) > 0
        or position('\' in cover_image_path) > 0
        or position('//' in cover_image_path) > 0
        or split_part(cover_image_path, '/', 1) <> family_id::text
        or split_part(cover_image_path, '/', 2) = ''
      );

    if v_bad_recipes > 0 then
      raise exception 'Constraint recipes_cover_image_family_path gagal: % baris memiliki cover_image_path di luar folder family.', v_bad_recipes;
    end if;

    alter table public.recipes
      add constraint recipes_cover_image_family_path
      check (
        cover_image_path is null or (
          position('..' in cover_image_path) = 0
          and position('\' in cover_image_path) = 0
          and position('//' in cover_image_path) = 0
          and split_part(cover_image_path, '/', 1) = family_id::text
          and split_part(cover_image_path, '/', 2) <> ''
        )
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.recipe_steps'::regclass
      and conname = 'recipe_steps_image_family_path'
  ) then
    select count(*) into v_bad_steps
    from public.recipe_steps
    where image_path is not null
      and (
        position('..' in image_path) > 0
        or position('\' in image_path) > 0
        or position('//' in image_path) > 0
        or split_part(image_path, '/', 1) <> family_id::text
        or split_part(image_path, '/', 2) = ''
      );

    if v_bad_steps > 0 then
      raise exception 'Constraint recipe_steps_image_family_path gagal: % baris memiliki image_path di luar folder family.', v_bad_steps;
    end if;

    alter table public.recipe_steps
      add constraint recipe_steps_image_family_path
      check (
        image_path is null or (
          position('..' in image_path) = 0
          and position('\' in image_path) = 0
          and position('//' in image_path) = 0
          and split_part(image_path, '/', 1) = family_id::text
          and split_part(image_path, '/', 2) <> ''
        )
      );
  end if;
end $$;

create index if not exists idx_recipes_family_active_updated
  on public.recipes (family_id, is_archived, updated_at desc);

-- 4. Penyimpanan resep atomik beserta bahan dan langkah memasak (ADR-0004).
--    SECURITY INVOKER menjaga RLS dan composite FK tetap dievaluasi atas nama pemanggil.
create or replace function public.save_recipe(
  p_family_id uuid,
  p_recipe_id uuid default null,
  p_category_id uuid default null,
  p_title text default '',
  p_description text default null,
  p_servings numeric default null,
  p_preparation_minutes integer default null,
  p_cooking_minutes integer default null,
  p_difficulty text default 'easy',
  p_cover_image_path text default null,
  p_source_name text default null,
  p_notes text default null,
  p_is_favorite boolean default false,
  p_ingredients jsonb default '[]'::jsonb,
  p_steps jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_recipe_id uuid;
  v_title text;
  v_difficulty text;
  v_cover_path text;
  v_ing_count integer;
  v_step_count integer;
  v_elem record;
  v_ing_name text;
  v_ing_qty_raw text;
  v_ing_qty numeric(12,3);
  v_step_instruction text;
  v_step_img text;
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
    raise exception 'Nama resep wajib diisi'
      using errcode = '23514';
  end if;

  v_difficulty := coalesce(nullif(pg_catalog.btrim(p_difficulty), ''), 'easy');
  if v_difficulty not in ('easy', 'medium', 'hard') then
    raise exception 'Tingkat kesulitan resep tidak valid'
      using errcode = '23514';
  end if;

  v_cover_path := nullif(pg_catalog.btrim(p_cover_image_path), '');
  if v_cover_path is not null and not public.can_access_family_storage(v_cover_path) then
    raise exception 'Path foto sampul tidak valid untuk keluarga ini'
      using errcode = '23514';
  end if;

  if p_ingredients is null or pg_catalog.jsonb_typeof(p_ingredients) <> 'array' then
    raise exception 'Daftar bahan harus berupa array JSON'
      using errcode = '22023';
  end if;

  if p_steps is null or pg_catalog.jsonb_typeof(p_steps) <> 'array' then
    raise exception 'Daftar langkah memasak harus berupa array JSON'
      using errcode = '22023';
  end if;

  v_ing_count := pg_catalog.jsonb_array_length(p_ingredients);
  if v_ing_count < 1 or v_ing_count > 150 then
    raise exception 'Resep memerlukan minimal 1 dan maksimal 150 bahan'
      using errcode = '23514';
  end if;

  v_step_count := pg_catalog.jsonb_array_length(p_steps);
  if v_step_count < 1 or v_step_count > 100 then
    raise exception 'Resep memerlukan minimal 1 dan maksimal 100 langkah memasak'
      using errcode = '23514';
  end if;

  if p_recipe_id is null then
    insert into public.recipes (
      family_id,
      category_id,
      title,
      description,
      servings,
      preparation_minutes,
      cooking_minutes,
      difficulty,
      cover_image_path,
      source_name,
      notes,
      is_favorite
    )
    values (
      p_family_id,
      p_category_id,
      v_title,
      nullif(pg_catalog.btrim(p_description), ''),
      p_servings,
      p_preparation_minutes,
      p_cooking_minutes,
      v_difficulty,
      v_cover_path,
      nullif(pg_catalog.btrim(p_source_name), ''),
      nullif(pg_catalog.btrim(p_notes), ''),
      coalesce(p_is_favorite, false)
    )
    returning id into v_recipe_id;
  else
    update public.recipes
    set category_id = p_category_id,
        title = v_title,
        description = nullif(pg_catalog.btrim(p_description), ''),
        servings = p_servings,
        preparation_minutes = p_preparation_minutes,
        cooking_minutes = p_cooking_minutes,
        difficulty = v_difficulty,
        cover_image_path = v_cover_path,
        source_name = nullif(pg_catalog.btrim(p_source_name), ''),
        notes = nullif(pg_catalog.btrim(p_notes), ''),
        is_favorite = coalesce(p_is_favorite, false)
    where id = p_recipe_id
      and family_id = p_family_id
    returning id into v_recipe_id;

    if v_recipe_id is null then
      raise exception 'Resep tidak ditemukan atau bukan milik keluarga ini'
        using errcode = 'P0002';
    end if;

    delete from public.recipe_ingredients
    where recipe_id = v_recipe_id
      and family_id = p_family_id;

    delete from public.recipe_steps
    where recipe_id = v_recipe_id
      and family_id = p_family_id;
  end if;

  for v_elem in
    select item, (ord - 1)::integer as sort_idx
    from pg_catalog.jsonb_array_elements(p_ingredients) with ordinality as t(item, ord)
  loop
    if pg_catalog.jsonb_typeof(v_elem.item) <> 'object' then
      raise exception 'Setiap item bahan harus berupa objek JSON'
        using errcode = '22023';
    end if;

    v_ing_name := pg_catalog.btrim(coalesce(v_elem.item ->> 'ingredient_name', ''));
    if v_ing_name = '' then
      raise exception 'Nama bahan pada urutan % wajib diisi', v_elem.sort_idx + 1
        using errcode = '23514';
    end if;

    v_ing_qty_raw := nullif(pg_catalog.btrim(v_elem.item ->> 'quantity'), '');
    if v_ing_qty_raw is null then
      v_ing_qty := null;
    else
      v_ing_qty := v_ing_qty_raw::numeric(12,3);
    end if;

    insert into public.recipe_ingredients (
      family_id,
      recipe_id,
      ingredient_name,
      quantity,
      unit,
      notes,
      sort_order
    )
    values (
      p_family_id,
      v_recipe_id,
      v_ing_name,
      v_ing_qty,
      nullif(pg_catalog.btrim(v_elem.item ->> 'unit'), ''),
      nullif(pg_catalog.btrim(v_elem.item ->> 'notes'), ''),
      v_elem.sort_idx
    );
  end loop;

  for v_elem in
    select item, (ord - 1)::integer as sort_idx
    from pg_catalog.jsonb_array_elements(p_steps) with ordinality as t(item, ord)
  loop
    if pg_catalog.jsonb_typeof(v_elem.item) <> 'object' then
      raise exception 'Setiap langkah memasak harus berupa objek JSON'
        using errcode = '22023';
    end if;

    v_step_instruction := pg_catalog.btrim(coalesce(v_elem.item ->> 'instruction', ''));
    if v_step_instruction = '' then
      raise exception 'Instruksi langkah memasak nomor % wajib diisi', v_elem.sort_idx + 1
        using errcode = '23514';
    end if;

    v_step_img := nullif(pg_catalog.btrim(v_elem.item ->> 'image_path'), '');
    if v_step_img is not null and not public.can_access_family_storage(v_step_img) then
      raise exception 'Path gambar langkah nomor % tidak valid untuk keluarga ini', v_elem.sort_idx + 1
        using errcode = '23514';
    end if;

    insert into public.recipe_steps (
      family_id,
      recipe_id,
      instruction,
      image_path,
      sort_order
    )
    values (
      p_family_id,
      v_recipe_id,
      v_step_instruction,
      v_step_img,
      v_elem.sort_idx
    );
  end loop;

  return v_recipe_id;
end;
$$;

revoke all on function public.save_recipe(
  uuid, uuid, uuid, text, text, numeric, integer, integer, text, text, text, text, boolean, jsonb, jsonb
) from public, anon;

grant execute on function public.save_recipe(
  uuid, uuid, uuid, text, text, numeric, integer, integer, text, text, text, text, boolean, jsonb, jsonb
) to authenticated;

-- 5. Catat versi migration.
insert into public.schema_migrations (version, description)
values ('003', 'Recipes module: private recipe-images bucket, storage RLS, path constraints, atomic save_recipe RPC')
on conflict (version) do nothing;

commit;
