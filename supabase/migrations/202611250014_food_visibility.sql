alter table public.users add column food_catalog_revision bigint not null default 0;

create table public.food_hidden_by_user (
  user_id uuid not null references public.users(id) on delete cascade,
  food_id uuid not null references public.foods(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (user_id, food_id)
);

create index food_hidden_by_user_food_id_idx on public.food_hidden_by_user(food_id);
alter table public.food_hidden_by_user enable row level security;
revoke all on public.food_hidden_by_user from public, anon, authenticated;
grant select, insert, delete on public.food_hidden_by_user to meal_app;
create policy meal_app_food_hidden_access on public.food_hidden_by_user
  for all to meal_app using (true) with check (true);
