-- Family Apps: initial schema
-- Apply once through Supabase Dashboard > SQL Editor.
-- Single owner account; household members are profiles, not auth accounts.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'My Family',
  timezone text not null default 'Asia/Jakarta',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  display_name text not null,
  relationship text,
  birth_date date,
  avatar_path text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint family_members_name_not_blank check (length(trim(display_name)) > 0)
);

create table if not exists public.app_settings (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null unique references public.families(id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.schema_migrations (
  version text primary key,
  description text not null,
  applied_at timestamptz not null default now()
);

create table if not exists public.recipe_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recipe_categories_name_unique unique (family_id, name)
);

create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  category_id uuid references public.recipe_categories(id) on delete set null,
  title text not null,
  description text,
  servings numeric(6,2),
  preparation_minutes integer,
  cooking_minutes integer,
  difficulty text not null default 'easy' check (difficulty in ('easy','medium','hard')),
  cover_image_path text,
  source_name text,
  notes text,
  is_favorite boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recipes_title_not_blank check (length(trim(title)) > 0),
  constraint recipes_prep_minutes_nonnegative check (preparation_minutes is null or preparation_minutes >= 0),
  constraint recipes_cook_minutes_nonnegative check (cooking_minutes is null or cooking_minutes >= 0)
);

create table if not exists public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  ingredient_name text not null,
  quantity numeric(12,3),
  unit text,
  notes text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint recipe_ingredients_name_not_blank check (length(trim(ingredient_name)) > 0)
);

create table if not exists public.recipe_steps (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  instruction text not null,
  image_path text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint recipe_steps_instruction_not_blank check (length(trim(instruction)) > 0)
);

create table if not exists public.exercise_categories (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercise_categories_name_unique unique (family_id, name)
);

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  category_id uuid references public.exercise_categories(id) on delete set null,
  name text not null,
  description text,
  instructions text,
  muscle_group text,
  equipment text,
  media_path text,
  default_duration_seconds integer,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercises_name_not_blank check (length(trim(name)) > 0)
);

create table if not exists public.workout_plans (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  description text,
  goal text,
  estimated_duration_minutes integer,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workout_plans_name_not_blank check (length(trim(name)) > 0)
);

create table if not exists public.workout_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.workout_plans(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  sort_order integer not null default 0,
  sets_count integer,
  reps_count integer,
  duration_seconds integer,
  rest_seconds integer,
  notes text,
  created_at timestamptz not null default now(),
  constraint workout_plan_items_sets_positive check (sets_count is null or sets_count > 0),
  constraint workout_plan_items_reps_positive check (reps_count is null or reps_count > 0)
);

create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  plan_id uuid references public.workout_plans(id) on delete set null,
  member_id uuid references public.family_members(id) on delete set null,
  scheduled_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  status text not null default 'planned' check (status in ('planned','in_progress','completed','skipped')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_session_items (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid references public.exercises(id) on delete set null,
  exercise_name_snapshot text not null,
  sets_completed integer,
  reps_completed integer,
  duration_seconds integer,
  weight_kg numeric(8,2),
  notes text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Indexes for common filters and joins.
create index if not exists idx_family_members_family on public.family_members(family_id);
create index if not exists idx_recipes_family on public.recipes(family_id);
create index if not exists idx_recipes_category on public.recipes(category_id);
create index if not exists idx_recipe_ingredients_recipe on public.recipe_ingredients(recipe_id);
create index if not exists idx_recipe_steps_recipe on public.recipe_steps(recipe_id);
create index if not exists idx_exercises_family on public.exercises(family_id);
create index if not exists idx_workout_plans_family on public.workout_plans(family_id);
create index if not exists idx_workout_plan_items_plan on public.workout_plan_items(plan_id);
create index if not exists idx_workout_sessions_family_schedule on public.workout_sessions(family_id, scheduled_at);
create index if not exists idx_workout_sessions_member on public.workout_sessions(member_id);
create index if not exists idx_workout_session_items_session on public.workout_session_items(session_id);

-- Updated-at triggers.
do $$
declare t text;
begin
  foreach t in array array[
    'families','family_members','app_settings','recipe_categories','recipes',
    'exercise_categories','exercises','workout_plans','workout_sessions'
  ]
  loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', t, t);
    execute format('create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- Helper: checks whether the authenticated user owns the supplied family.
-- SECURITY DEFINER avoids recursive RLS evaluation on the families table.
create or replace function public.is_family_owner(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.families f
    where f.id = p_family_id
      and f.owner_user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_family_owner(uuid) from public;
grant execute on function public.is_family_owner(uuid) to authenticated;

-- Enable RLS everywhere exposed to the browser.
alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.app_settings enable row level security;
alter table public.schema_migrations enable row level security;
alter table public.recipe_categories enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_steps enable row level security;
alter table public.exercise_categories enable row level security;
alter table public.exercises enable row level security;
alter table public.workout_plans enable row level security;
alter table public.workout_plan_items enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_session_items enable row level security;

-- Family root: only the authenticated owner can access it.
drop policy if exists families_owner_all on public.families;
create policy families_owner_all on public.families
for all to authenticated
using (owner_user_id = (select auth.uid()))
with check (owner_user_id = (select auth.uid()));

-- Direct family_id tables.
do $$
declare t text;
begin
  foreach t in array array[
    'family_members','app_settings','recipe_categories','recipes',
    'exercise_categories','exercises','workout_plans','workout_sessions'
  ]
  loop
    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_family_owner(family_id)) with check (public.is_family_owner(family_id))',
      t || '_owner_all', t
    );
  end loop;
end $$;

-- Child tables are scoped through their parent record.
drop policy if exists recipe_ingredients_owner_all on public.recipe_ingredients;
create policy recipe_ingredients_owner_all on public.recipe_ingredients
for all to authenticated
using (exists (
  select 1 from public.recipes r
  where r.id = recipe_id and public.is_family_owner(r.family_id)
))
with check (exists (
  select 1 from public.recipes r
  where r.id = recipe_id and public.is_family_owner(r.family_id)
));

drop policy if exists recipe_steps_owner_all on public.recipe_steps;
create policy recipe_steps_owner_all on public.recipe_steps
for all to authenticated
using (exists (
  select 1 from public.recipes r
  where r.id = recipe_id and public.is_family_owner(r.family_id)
))
with check (exists (
  select 1 from public.recipes r
  where r.id = recipe_id and public.is_family_owner(r.family_id)
));

drop policy if exists workout_plan_items_owner_all on public.workout_plan_items;
create policy workout_plan_items_owner_all on public.workout_plan_items
for all to authenticated
using (exists (
  select 1 from public.workout_plans p
  where p.id = plan_id and public.is_family_owner(p.family_id)
))
with check (exists (
  select 1 from public.workout_plans p
  where p.id = plan_id and public.is_family_owner(p.family_id)
));

drop policy if exists workout_session_items_owner_all on public.workout_session_items;
create policy workout_session_items_owner_all on public.workout_session_items
for all to authenticated
using (exists (
  select 1 from public.workout_sessions s
  where s.id = session_id and public.is_family_owner(s.family_id)
))
with check (exists (
  select 1 from public.workout_sessions s
  where s.id = session_id and public.is_family_owner(s.family_id)
));

-- Migration ledger is deliberately not browser-accessible.
revoke all on public.schema_migrations from anon, authenticated;

insert into public.schema_migrations(version, description)
values ('001', 'Initial family core, recipe and workout schema')
on conflict (version) do nothing;
