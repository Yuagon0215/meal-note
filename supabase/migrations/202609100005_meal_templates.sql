create table meal_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meal_templates_user_id_idx on meal_templates(user_id, updated_at desc);

create table meal_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references meal_templates(id) on delete cascade,
  food_id uuid references foods(id) on delete set null,
  food_name_snapshot text not null,
  food_snapshot jsonb not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit text not null,
  sort_order integer not null
);
create index meal_template_items_template_id_idx on meal_template_items(template_id, sort_order);

alter table meal_templates enable row level security;
alter table meal_template_items enable row level security;
grant select, insert, update, delete on meal_templates, meal_template_items to meal_app;
create policy meal_app_meal_templates_access on meal_templates for all to meal_app using (true) with check (true);
create policy meal_app_meal_template_items_access on meal_template_items for all to meal_app using (true) with check (true);
