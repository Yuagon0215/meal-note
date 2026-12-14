alter table users
  add column beast_mode_enabled boolean not null default false,
  add column daily_protein_target numeric(8,2) not null default 150 check (daily_protein_target > 0 and daily_protein_target <= 1000),
  add column daily_fat_target numeric(8,2) not null default 60 check (daily_fat_target > 0 and daily_fat_target <= 1000),
  add column daily_carbs_target numeric(8,2) not null default 250 check (daily_carbs_target > 0 and daily_carbs_target <= 1000);

create table beast_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  achieved_on date not null,
  protein_target numeric(8,2) not null,
  fat_target numeric(8,2) not null,
  carbs_target numeric(8,2) not null,
  protein_total numeric(14,6) not null,
  fat_total numeric(14,6) not null,
  carbs_total numeric(14,6) not null,
  message_key text not null,
  motion text not null check (motion in ('curl','squat','bench')),
  notification_shown_at timestamptz,
  celebration_seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique(user_id, achieved_on)
);
create index beast_achievements_user_day_idx on beast_achievements(user_id, achieved_on desc);
alter table beast_achievements enable row level security;
revoke all on beast_achievements from public, anon, authenticated;
grant select, insert, update, delete on beast_achievements to meal_app;
create policy meal_app_beast_achievements_access on beast_achievements for all to meal_app using (true) with check (true);
