alter table public.users
  add column skip_food_hide_confirmation boolean not null default false,
  add column skip_food_trash_confirmation boolean not null default false;
