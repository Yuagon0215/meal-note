create table meal_template_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  request_id uuid not null,
  template_id uuid references meal_templates(id) on delete set null,
  eaten_on date not null,
  meal_type text not null check (meal_type in ('breakfast','lunch','dinner','supplement','other')),
  created_at timestamptz not null default now(),
  unique(user_id, request_id)
);

alter table meal_items
  add column source_template_id uuid references meal_templates(id) on delete set null,
  add column source_template_item_id uuid references meal_template_items(id) on delete set null,
  add column template_application_id uuid references meal_template_applications(id) on delete set null;

create unique index meal_items_template_source_unique
  on meal_items(user_id, eaten_on, meal_type, source_template_item_id)
  where source_template_item_id is not null;
create index meal_template_applications_user_date_idx
  on meal_template_applications(user_id, eaten_on, meal_type, created_at desc);

alter table meal_template_applications enable row level security;
revoke all on meal_template_applications from public, anon, authenticated;
grant select, insert, delete on meal_template_applications to meal_app;
create policy meal_app_template_applications_access on meal_template_applications
  for all to meal_app using (true) with check (true);

-- Existing meal rows cannot be linked to a particular template item without
-- ambiguity. Keep their provenance NULL instead of guessing during migration.
