create extension if not exists pg_trgm;

alter table foods
  alter column calories drop not null,
  alter column protein_g drop not null,
  alter column fat_g drop not null,
  alter column carbs_g drop not null;

alter table foods
  add column normalized_display_name text,
  add column normalized_official_name text,
  add column nutrition_metadata jsonb not null default '{}'::jsonb;

update foods
set normalized_display_name = lower(trim(display_name)),
    normalized_official_name = case when official_name is null then null else lower(trim(official_name)) end;

alter table foods alter column normalized_display_name set not null;

create unique index foods_mext_source_unique
  on foods(source_type, source_version, source_code)
  where source_type = 'MEXT';
create index foods_normalized_display_prefix_idx
  on foods(normalized_display_name text_pattern_ops)
  where deleted_at is null;
create index foods_normalized_display_trgm_idx
  on foods using gin(normalized_display_name gin_trgm_ops)
  where deleted_at is null;
create index foods_normalized_official_trgm_idx
  on foods using gin(normalized_official_name gin_trgm_ops)
  where deleted_at is null and normalized_official_name is not null;

create table food_aliases (
  id uuid primary key default gen_random_uuid(),
  food_id uuid not null references foods(id) on delete cascade,
  alias text not null check (length(trim(alias)) between 1 and 120),
  normalized_alias text not null,
  created_at timestamptz not null default now(),
  unique(food_id, normalized_alias)
);
create index food_aliases_normalized_prefix_idx on food_aliases(normalized_alias text_pattern_ops);
create index food_aliases_normalized_trgm_idx on food_aliases using gin(normalized_alias gin_trgm_ops);

alter table food_aliases enable row level security;
grant select, insert, update, delete on table food_aliases to meal_app;
create policy meal_app_food_aliases_access on food_aliases for all to meal_app using (true) with check (true);

alter table foods add constraint foods_user_nutrition_required check (
  source_type <> 'USER' or
  (calories is not null and protein_g is not null and fat_g is not null and carbs_g is not null)
);
