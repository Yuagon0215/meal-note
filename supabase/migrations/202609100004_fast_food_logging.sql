create table food_favorites (
  user_id uuid not null references users(id) on delete cascade,
  food_id uuid not null references foods(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, food_id)
);

create index food_favorites_food_id_idx on food_favorites(food_id);

alter table food_favorites enable row level security;
grant select, insert, update, delete on table food_favorites to meal_app;
create policy meal_app_food_favorites_access on food_favorites for all to meal_app using (true) with check (true);
