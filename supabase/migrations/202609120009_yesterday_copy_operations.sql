create table meal_copy_operations (
  user_id uuid not null references users(id) on delete cascade,
  source_date date not null,
  target_date date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'supplement', 'other')),
  created_at timestamptz not null default now(),
  primary key (user_id, source_date, target_date, meal_type),
  check (target_date = source_date + 1)
);

alter table meal_copy_operations enable row level security;
revoke all on meal_copy_operations from public, anon, authenticated;
grant select, insert, delete on meal_copy_operations to meal_app;
create policy meal_app_meal_copy_operations_access on meal_copy_operations for all to meal_app using (true) with check (true);
