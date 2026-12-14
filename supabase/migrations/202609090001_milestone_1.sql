create extension if not exists pgcrypto;

create table users (
  id uuid primary key default gen_random_uuid(),
  username text not null check (username ~ '^[A-Za-z0-9_-]{3,32}$'),
  normalized_username text not null unique check (normalized_username ~ '^[a-z0-9_-]{3,32}$'),
  password_hash text not null,
  display_name text check (display_name is null or length(display_name) <= 80),
  recovery_email text,
  recovery_email_normalized text,
  recovery_email_verified_at timestamptz,
  password_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  disabled_at timestamptz
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash bytea not null unique,
  idle_expires_at timestamptz not null,
  absolute_expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  check (idle_expires_at <= absolute_expires_at)
);
create index sessions_user_id_idx on sessions(user_id);
create index sessions_expiry_idx on sessions(idle_expires_at, absolute_expires_at) where revoked_at is null;

create table foods (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid references users(id) on delete cascade,
  source_food_id uuid references foods(id) on delete set null,
  source_type text not null,
  source_code text,
  source_version text,
  official_name text,
  display_name text not null check (length(trim(display_name)) between 1 and 120),
  category text,
  subcategory text,
  food_state text,
  nutrition_basis_quantity numeric(12,4) not null check (nutrition_basis_quantity > 0),
  nutrition_basis_unit text not null,
  default_unit text not null,
  grams_per_unit numeric(12,4) check (grams_per_unit is null or grams_per_unit > 0),
  calories numeric(14,6) not null check (calories >= 0),
  protein_g numeric(14,6) not null check (protein_g >= 0),
  fat_g numeric(14,6) not null check (fat_g >= 0),
  carbs_g numeric(14,6) not null check (carbs_g >= 0),
  is_featured boolean not null default false,
  search_priority integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check ((source_type = 'USER' and owner_user_id is not null) or source_type <> 'USER')
);
create index foods_owner_name_idx on foods(owner_user_id, display_name) where deleted_at is null;

create table meal_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  eaten_on date not null,
  meal_type text not null check (meal_type in ('breakfast','lunch','dinner','supplement','other')),
  food_id uuid references foods(id) on delete set null,
  food_name_snapshot text not null,
  food_snapshot jsonb not null check ((food_snapshot->>'schemaVersion')::integer = 1),
  quantity numeric(12,4) not null check (quantity > 0),
  unit text not null,
  weight_g numeric(12,4) check (weight_g is null or weight_g > 0),
  calories numeric(14,6) not null check (calories >= 0),
  protein_g numeric(14,6) not null check (protein_g >= 0),
  fat_g numeric(14,6) not null check (fat_g >= 0),
  carbs_g numeric(14,6) not null check (carbs_g >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meal_items_user_day_idx on meal_items(user_id, eaten_on, meal_type, created_at);
create index meal_items_recent_food_idx on meal_items(user_id, food_id, created_at desc);

-- Private tables are never queried from the browser. RLS is enabled as an additional deny-by-default guard.
alter table users enable row level security;
alter table sessions enable row level security;
alter table foods enable row level security;
alter table meal_items enable row level security;
