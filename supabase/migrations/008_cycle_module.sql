-- =====================================================================
-- Family Apps: 008_cycle_module
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor
--         setelah disetujui pemilik produk.
--
-- Tujuan:
--   Menyiapkan backend Modul Siklus Haid untuk pencatatan pribadi anggota
--   keluarga, mengikuti ADR-0001 (family_id + composite FK + RLS), ADR-0004
--   (penyimpanan atomik lewat RPC), dan ADR-0006 (model siklus):
--   1. Tabel public.cycle_profiles: pengaturan per anggota (panjang siklus,
--      durasi haid) yang menjadi nilai awal sebelum riwayat cukup.
--   2. Tabel public.cycle_periods: rentang haid dengan tanggal mulai wajib
--      dan tanggal selesai opsional; satu catatan per anggota per tanggal mulai.
--   3. Tabel public.cycle_day_logs: catatan harian (aliran, nyeri, suasana hati,
--      catatan) unik per anggota per tanggal.
--   4. Tabel anak public.cycle_day_symptoms: gejala per catatan harian,
--      relasional (bukan JSON) agar bisa diagregasi.
--   5. Fungsi RPC atomik public.save_cycle_day_log(...) yang menyimpan catatan
--      harian beserta gejalanya dalam satu transaksi.
--   6. RLS is_family_owner(family_id), grant eksplisit untuk authenticated,
--      trigger updated_at, dan trigger family_id immutable.
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/008_rollback.sql
-- Verifikasi: supabase/verification/008_verify.sql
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

-- ---------------------------------------------------------------------
-- 1. Pengaturan siklus per anggota keluarga.
--    Nilai panjang siklus 20-45 dan durasi haid 1-15 dibatasi karena di luar
--    rentang itu perkiraan menjadi tidak bermakna; nilai di luar rentang
--    tetap bisa dicatat sebagai riwayat, hanya bukan sebagai nilai awal.
-- ---------------------------------------------------------------------
create table if not exists public.cycle_profiles (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null,
  cycle_length_days smallint not null default 28,
  period_length_days smallint not null default 5,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cycle_profiles_family_id_id_key unique (family_id, id),
  constraint cycle_profiles_member_unique unique (family_id, member_id),
  constraint cycle_profiles_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete cascade,
  constraint cycle_profiles_cycle_length_valid check (cycle_length_days between 20 and 45),
  constraint cycle_profiles_period_length_valid check (period_length_days between 1 and 15)
);

create index if not exists idx_cycle_profiles_family_member
  on public.cycle_profiles (family_id, member_id);

drop trigger if exists trg_cycle_profiles_updated_at on public.cycle_profiles;
create trigger trg_cycle_profiles_updated_at
  before update on public.cycle_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_cycle_profiles_family_id_immutable on public.cycle_profiles;
create trigger trg_cycle_profiles_family_id_immutable
  before update on public.cycle_profiles
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.cycle_profiles enable row level security;

drop policy if exists cycle_profiles_owner_all on public.cycle_profiles;
create policy cycle_profiles_owner_all on public.cycle_profiles
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.cycle_profiles from anon, public;
grant select, insert, update, delete on table public.cycle_profiles to authenticated;

-- ---------------------------------------------------------------------
-- 2. Catatan rentang haid.
--    ended_on null berarti haid belum ditutup; aplikasi tetap memakai durasi
--    perkiraan saat menampilkan kalender, tanpa menulis tanggal selesai palsu.
-- ---------------------------------------------------------------------
create table if not exists public.cycle_periods (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null,
  started_on date not null,
  ended_on date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cycle_periods_family_id_id_key unique (family_id, id),
  constraint cycle_periods_member_start_unique unique (family_id, member_id, started_on),
  constraint cycle_periods_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete cascade,
  constraint cycle_periods_end_after_start check (ended_on is null or ended_on >= started_on),
  constraint cycle_periods_started_sane check (started_on >= date '1900-01-01')
);

create index if not exists idx_cycle_periods_family_member_started
  on public.cycle_periods (family_id, member_id, started_on desc);

drop trigger if exists trg_cycle_periods_updated_at on public.cycle_periods;
create trigger trg_cycle_periods_updated_at
  before update on public.cycle_periods
  for each row execute function public.set_updated_at();

drop trigger if exists trg_cycle_periods_family_id_immutable on public.cycle_periods;
create trigger trg_cycle_periods_family_id_immutable
  before update on public.cycle_periods
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.cycle_periods enable row level security;

drop policy if exists cycle_periods_owner_all on public.cycle_periods;
create policy cycle_periods_owner_all on public.cycle_periods
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.cycle_periods from anon, public;
grant select, insert, update, delete on table public.cycle_periods to authenticated;

-- ---------------------------------------------------------------------
-- 3. Catatan harian (aliran, nyeri, suasana hati, catatan bebas).
--    Unik per anggota per tanggal agar satu hari hanya punya satu catatan;
--    RPC di bawah memakai konflik ini untuk memperbarui catatan yang ada.
-- ---------------------------------------------------------------------
create table if not exists public.cycle_day_logs (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null,
  log_date date not null,
  flow text,
  pain_level smallint,
  mood text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cycle_day_logs_family_id_id_key unique (family_id, id),
  constraint cycle_day_logs_member_date_unique unique (family_id, member_id, log_date),
  constraint cycle_day_logs_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete cascade,
  constraint cycle_day_logs_flow_valid check (
    flow is null or flow in ('none', 'light', 'medium', 'heavy')
  ),
  constraint cycle_day_logs_pain_valid check (pain_level is null or pain_level between 0 and 10),
  constraint cycle_day_logs_mood_valid check (
    mood is null or mood in ('happy', 'calm', 'neutral', 'irritable', 'sad', 'anxious')
  ),
  constraint cycle_day_logs_date_sane check (log_date >= date '1900-01-01')
);

create index if not exists idx_cycle_day_logs_family_member_date
  on public.cycle_day_logs (family_id, member_id, log_date desc);

drop trigger if exists trg_cycle_day_logs_updated_at on public.cycle_day_logs;
create trigger trg_cycle_day_logs_updated_at
  before update on public.cycle_day_logs
  for each row execute function public.set_updated_at();

drop trigger if exists trg_cycle_day_logs_family_id_immutable on public.cycle_day_logs;
create trigger trg_cycle_day_logs_family_id_immutable
  before update on public.cycle_day_logs
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.cycle_day_logs enable row level security;

drop policy if exists cycle_day_logs_owner_all on public.cycle_day_logs;
create policy cycle_day_logs_owner_all on public.cycle_day_logs
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.cycle_day_logs from anon, public;
grant select, insert, update, delete on table public.cycle_day_logs to authenticated;

-- ---------------------------------------------------------------------
-- 4. Gejala per catatan harian (relasional, bukan kolom JSON).
--    family_id diisi dari induk oleh set_child_family_id (pola 002), lalu
--    dikunci immutable.
-- ---------------------------------------------------------------------
create table if not exists public.cycle_day_symptoms (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  log_id uuid not null,
  symptom text not null,
  created_at timestamptz not null default now(),
  constraint cycle_day_symptoms_log_symptom_unique unique (log_id, symptom),
  constraint cycle_day_symptoms_log_family_fkey
    foreign key (family_id, log_id)
    references public.cycle_day_logs (family_id, id)
    on delete cascade,
  constraint cycle_day_symptoms_valid check (
    symptom in (
      'cramps', 'headache', 'bloating', 'backache', 'fatigue', 'acne',
      'nausea', 'cravings', 'insomnia', 'discharge', 'dizziness'
    )
  )
);

create index if not exists idx_cycle_day_symptoms_log
  on public.cycle_day_symptoms (log_id);

create index if not exists idx_cycle_day_symptoms_family
  on public.cycle_day_symptoms (family_id);

drop trigger if exists trg_cycle_day_symptoms_set_family_id on public.cycle_day_symptoms;
create trigger trg_cycle_day_symptoms_set_family_id
  before insert on public.cycle_day_symptoms
  for each row execute function public.set_child_family_id('cycle_day_logs', 'log_id');

drop trigger if exists trg_cycle_day_symptoms_family_id_immutable on public.cycle_day_symptoms;
create trigger trg_cycle_day_symptoms_family_id_immutable
  before update on public.cycle_day_symptoms
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.cycle_day_symptoms enable row level security;

drop policy if exists cycle_day_symptoms_owner_all on public.cycle_day_symptoms;
create policy cycle_day_symptoms_owner_all on public.cycle_day_symptoms
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.cycle_day_symptoms from anon, public;
grant select, insert, update, delete on table public.cycle_day_symptoms to authenticated;

-- ---------------------------------------------------------------------
-- 5. RPC atomik: simpan catatan harian beserta gejalanya (ADR-0004).
--    SECURITY INVOKER: seluruh akses tetap melewati RLS pemanggil.
--    Catatan lama pada tanggal yang sama diperbarui, bukan diduplikasi.
-- ---------------------------------------------------------------------
create or replace function public.save_cycle_day_log(
  p_family_id uuid,
  p_member_id uuid,
  p_log_date date,
  p_flow text default null,
  p_pain_level smallint default null,
  p_mood text default null,
  p_notes text default null,
  p_symptoms jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_log_id uuid;
  v_symptom text;
begin
  if p_family_id is null or p_member_id is null then
    raise exception 'family_id dan member_id wajib diisi'
      using errcode = '23514';
  end if;

  if not public.is_family_owner(p_family_id) then
    raise exception 'Anda tidak memiliki akses ke keluarga ini'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.family_members
    where id = p_member_id
      and family_id = p_family_id
  ) then
    raise exception 'Anggota keluarga tidak ditemukan pada keluarga ini'
      using errcode = '23503';
  end if;

  if p_log_date is null then
    raise exception 'Tanggal catatan wajib diisi'
      using errcode = '23514';
  end if;

  if p_flow is not null and p_flow not in ('none', 'light', 'medium', 'heavy') then
    raise exception 'Aliran haid tidak dikenal: %', p_flow
      using errcode = '23514';
  end if;

  if p_pain_level is not null and (p_pain_level < 0 or p_pain_level > 10) then
    raise exception 'Tingkat nyeri harus berada di antara 0 dan 10'
      using errcode = '23514';
  end if;

  if p_mood is not null and p_mood not in ('happy', 'calm', 'neutral', 'irritable', 'sad', 'anxious') then
    raise exception 'Suasana hati tidak dikenal: %', p_mood
      using errcode = '23514';
  end if;

  if p_symptoms is null or pg_catalog.jsonb_typeof(p_symptoms) <> 'array' then
    raise exception 'Daftar gejala harus berupa array JSON'
      using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(p_symptoms) > 11 then
    raise exception 'Terlalu banyak gejala dalam satu catatan'
      using errcode = '23514';
  end if;

  for v_symptom in
    select distinct s.value
    from pg_catalog.jsonb_array_elements_text(p_symptoms) as s(value)
  loop
    if v_symptom not in (
      'cramps', 'headache', 'bloating', 'backache', 'fatigue', 'acne',
      'nausea', 'cravings', 'insomnia', 'discharge', 'dizziness'
    ) then
      raise exception 'Gejala tidak dikenal: %', v_symptom
        using errcode = '23514';
    end if;
  end loop;

  insert into public.cycle_day_logs (
    family_id,
    member_id,
    log_date,
    flow,
    pain_level,
    mood,
    notes
  )
  values (
    p_family_id,
    p_member_id,
    p_log_date,
    p_flow,
    p_pain_level,
    p_mood,
    nullif(pg_catalog.btrim(p_notes), '')
  )
  on conflict (family_id, member_id, log_date) do update
    set flow = excluded.flow,
        pain_level = excluded.pain_level,
        mood = excluded.mood,
        notes = excluded.notes
  returning id into v_log_id;

  delete from public.cycle_day_symptoms
  where log_id = v_log_id;

  insert into public.cycle_day_symptoms (family_id, log_id, symptom)
  select distinct p_family_id, v_log_id, s.value
  from pg_catalog.jsonb_array_elements_text(p_symptoms) as s(value);

  return v_log_id;
end;
$$;

revoke all on function public.save_cycle_day_log(
  uuid, uuid, date, text, smallint, text, text, jsonb
) from public, anon;

grant execute on function public.save_cycle_day_log(
  uuid, uuid, date, text, smallint, text, text, jsonb
) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Catat versi migration.
-- ---------------------------------------------------------------------
insert into public.schema_migrations (version, description)
values ('008', 'Cycle module: cycle_profiles, cycle_periods, cycle_day_logs, cycle_day_symptoms, atomic save_cycle_day_log RPC')
on conflict (version) do nothing;

commit;
