-- =====================================================================
-- Family Apps: 009_health_module
-- STATUS: SIAP REVIEW. Jalankan manual di Supabase Dashboard > SQL Editor
--         setelah disetujui pemilik produk.
--
-- Tujuan:
--   Menyiapkan backend Modul Kesehatan Keluarga, mengikuti ADR-0001
--   (family_id + composite FK + RLS) dan ADR-0007 (model catatan kesehatan):
--   1. Tabel public.health_profiles: satu profil per anggota (golongan darah,
--      alergi, kondisi/riwayat, catatan).
--   2. Tabel public.health_vaccinations: catatan imunisasi per dosis dengan
--      tanggal pemberian dan/atau jadwal berikutnya.
--   3. Tabel public.health_medications: obat dengan dosis, frekuensi, periode,
--      dan status aktif.
--   4. Tabel public.health_measurements: pengukuran berat, tinggi, tekanan
--      darah, dan suhu pada satu tanggal.
--   5. Tabel public.health_visits: kunjungan dokter/puskesmas dengan hasil dan
--      jadwal kontrol lanjutan.
--   6. Index untuk jadwal berikutnya, obat aktif, pengukuran terbaru, dan
--      kunjungan; RLS is_family_owner(family_id); trigger updated_at dan
--      family_id immutable.
--
-- Catatan: seluruh tabel adalah catatan per anggota, bukan data medis resmi.
-- Modul ini tidak menyimpan diagnosis resmi atau hasil laboratorium mentah.
--
-- Cara menjalankan: Supabase Dashboard > SQL Editor, tempel seluruh isi file lalu Run.
-- Pemulihan: supabase/rollbacks/009_rollback.sql
-- Verifikasi: supabase/verification/009_verify.sql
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
-- 1. Profil kesehatan per anggota.
-- ---------------------------------------------------------------------
create table if not exists public.health_profiles (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null,
  blood_type text not null default 'unknown',
  allergies text,
  conditions text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint health_profiles_member_unique unique (family_id, member_id),
  constraint health_profiles_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete cascade,
  constraint health_profiles_blood_type_valid check (
    blood_type in ('A', 'B', 'AB', 'O', 'unknown')
  )
);

create index if not exists idx_health_profiles_family_member
  on public.health_profiles (family_id, member_id);

drop trigger if exists trg_health_profiles_updated_at on public.health_profiles;
create trigger trg_health_profiles_updated_at
  before update on public.health_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_health_profiles_family_id_immutable on public.health_profiles;
create trigger trg_health_profiles_family_id_immutable
  before update on public.health_profiles
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.health_profiles enable row level security;

drop policy if exists health_profiles_owner_all on public.health_profiles;
create policy health_profiles_owner_all on public.health_profiles
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.health_profiles from anon, public;
grant select, insert, update, delete on table public.health_profiles to authenticated;

-- ---------------------------------------------------------------------
-- 2. Catatan imunisasi.
--    Minimal salah satu tanggal wajib ada: vaksin yang sudah diberikan atau
--    vaksin yang baru dijadwalkan. Keduanya boleh diisi bila dosis berikutnya
--    sudah ditentukan.
-- ---------------------------------------------------------------------
create table if not exists public.health_vaccinations (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null,
  vaccine_name text not null,
  dose_label text,
  administered_on date,
  next_due_on date,
  place text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint health_vaccinations_name_not_blank check (length(trim(vaccine_name)) > 0),
  constraint health_vaccinations_date_present check (
    administered_on is not null or next_due_on is not null
  ),
  constraint health_vaccinations_date_order check (
    administered_on is null or next_due_on is null or next_due_on >= administered_on
  ),
  constraint health_vaccinations_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete cascade
);

create index if not exists idx_health_vaccinations_member_due
  on public.health_vaccinations (family_id, member_id, next_due_on asc nulls last);

drop trigger if exists trg_health_vaccinations_updated_at on public.health_vaccinations;
create trigger trg_health_vaccinations_updated_at
  before update on public.health_vaccinations
  for each row execute function public.set_updated_at();

drop trigger if exists trg_health_vaccinations_family_id_immutable on public.health_vaccinations;
create trigger trg_health_vaccinations_family_id_immutable
  before update on public.health_vaccinations
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.health_vaccinations enable row level security;

drop policy if exists health_vaccinations_owner_all on public.health_vaccinations;
create policy health_vaccinations_owner_all on public.health_vaccinations
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.health_vaccinations from anon, public;
grant select, insert, update, delete on table public.health_vaccinations to authenticated;

-- ---------------------------------------------------------------------
-- 3. Catatan obat.
-- ---------------------------------------------------------------------
create table if not exists public.health_medications (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null,
  name text not null,
  dose text,
  frequency text,
  purpose text,
  started_on date,
  ended_on date,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint health_medications_name_not_blank check (length(trim(name)) > 0),
  constraint health_medications_date_order check (
    ended_on is null or started_on is null or ended_on >= started_on
  ),
  constraint health_medications_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete cascade
);

create index if not exists idx_health_medications_member_active
  on public.health_medications (family_id, member_id, is_active);

drop trigger if exists trg_health_medications_updated_at on public.health_medications;
create trigger trg_health_medications_updated_at
  before update on public.health_medications
  for each row execute function public.set_updated_at();

drop trigger if exists trg_health_medications_family_id_immutable on public.health_medications;
create trigger trg_health_medications_family_id_immutable
  before update on public.health_medications
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.health_medications enable row level security;

drop policy if exists health_medications_owner_all on public.health_medications;
create policy health_medications_owner_all on public.health_medications
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.health_medications from anon, public;
grant select, insert, update, delete on table public.health_medications to authenticated;

-- ---------------------------------------------------------------------
-- 4. Pengukuran tubuh.
--    Minimal satu angka wajib ada agar baris kosong tidak tersimpan.
--    Rentang di sini adalah batas kewajaran untuk mencegah salah ketik,
--    bukan penilaian medis.
-- ---------------------------------------------------------------------
create table if not exists public.health_measurements (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null,
  measured_on date not null,
  weight_kg numeric(6, 2),
  height_cm numeric(6, 2),
  systolic smallint,
  diastolic smallint,
  temperature_c numeric(4, 1),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint health_measurements_has_value check (
    weight_kg is not null
    or height_cm is not null
    or systolic is not null
    or diastolic is not null
    or temperature_c is not null
  ),
  constraint health_measurements_weight_range check (weight_kg is null or weight_kg between 0.1 and 500),
  constraint health_measurements_height_range check (height_cm is null or height_cm between 10 and 300),
  constraint health_measurements_systolic_range check (systolic is null or systolic between 50 and 260),
  constraint health_measurements_diastolic_range check (diastolic is null or diastolic between 30 and 180),
  constraint health_measurements_temperature_range check (
    temperature_c is null or temperature_c between 30 and 45
  ),
  constraint health_measurements_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete cascade
);

create index if not exists idx_health_measurements_member_date
  on public.health_measurements (family_id, member_id, measured_on desc);

drop trigger if exists trg_health_measurements_updated_at on public.health_measurements;
create trigger trg_health_measurements_updated_at
  before update on public.health_measurements
  for each row execute function public.set_updated_at();

drop trigger if exists trg_health_measurements_family_id_immutable on public.health_measurements;
create trigger trg_health_measurements_family_id_immutable
  before update on public.health_measurements
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.health_measurements enable row level security;

drop policy if exists health_measurements_owner_all on public.health_measurements;
create policy health_measurements_owner_all on public.health_measurements
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.health_measurements from anon, public;
grant select, insert, update, delete on table public.health_measurements to authenticated;

-- ---------------------------------------------------------------------
-- 5. Kunjungan dokter / puskesmas.
-- ---------------------------------------------------------------------
create table if not exists public.health_visits (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  member_id uuid not null,
  visited_on date not null,
  place text,
  doctor_name text,
  reason text,
  diagnosis text,
  follow_up_on date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint health_visits_follow_up_order check (
    follow_up_on is null or follow_up_on >= visited_on
  ),
  constraint health_visits_member_family_fkey
    foreign key (family_id, member_id)
    references public.family_members (family_id, id)
    on delete cascade
);

create index if not exists idx_health_visits_member_date
  on public.health_visits (family_id, member_id, visited_on desc);

create index if not exists idx_health_visits_member_follow_up
  on public.health_visits (family_id, member_id, follow_up_on asc nulls last);

drop trigger if exists trg_health_visits_updated_at on public.health_visits;
create trigger trg_health_visits_updated_at
  before update on public.health_visits
  for each row execute function public.set_updated_at();

drop trigger if exists trg_health_visits_family_id_immutable on public.health_visits;
create trigger trg_health_visits_family_id_immutable
  before update on public.health_visits
  for each row
  when (old.family_id is distinct from new.family_id)
  execute function public.prevent_family_id_change();

alter table public.health_visits enable row level security;

drop policy if exists health_visits_owner_all on public.health_visits;
create policy health_visits_owner_all on public.health_visits
  for all to authenticated
  using (public.is_family_owner(family_id))
  with check (public.is_family_owner(family_id));

revoke all on table public.health_visits from anon, public;
grant select, insert, update, delete on table public.health_visits to authenticated;

-- ---------------------------------------------------------------------
-- 6. Catat versi migration.
-- ---------------------------------------------------------------------
insert into public.schema_migrations (version, description)
values ('009', 'Health module: profiles, vaccinations, medications, measurements, visits with RLS and indexes')
on conflict (version) do nothing;

commit;
