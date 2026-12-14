create table meal_photos (
  user_id uuid not null references users(id) on delete cascade,
  eaten_on date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'supplement', 'other')),
  object_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/webp')),
  byte_size integer not null check (byte_size > 0 and byte_size <= 1048576),
  width integer not null check (width between 1 and 2000),
  height integer not null check (height between 1 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, eaten_on, meal_type)
);
create index meal_photos_user_date_idx on meal_photos(user_id, eaten_on);

create table daily_weights (
  user_id uuid not null references users(id) on delete cascade,
  recorded_on date not null,
  weight_kg numeric(5,2) not null check (weight_kg between 20 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, recorded_on)
);

-- Supabase-only infrastructure: private, compressed images with the same server limit.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('meal-photos', 'meal-photos', false, 1048576, array['image/jpeg','image/webp'])
on conflict(id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;

alter table meal_photos enable row level security;
alter table daily_weights enable row level security;
revoke all on meal_photos, daily_weights from public, anon, authenticated;
grant select, insert, update, delete on meal_photos, daily_weights to meal_app;
create policy meal_app_meal_photos_access on meal_photos for all to meal_app using (true) with check (true);
create policy meal_app_daily_weights_access on daily_weights for all to meal_app using (true) with check (true);
