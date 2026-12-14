do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'meal_app') then
    create role meal_app nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
end
$$;

grant usage on schema public to meal_app;
grant select, insert, update, delete on table users, sessions, foods, meal_items to meal_app;
grant meal_app to postgres;

create policy meal_app_users_access on users for all to meal_app using (true) with check (true);
create policy meal_app_sessions_access on sessions for all to meal_app using (true) with check (true);
create policy meal_app_foods_access on foods for all to meal_app using (true) with check (true);
create policy meal_app_meal_items_access on meal_items for all to meal_app using (true) with check (true);

comment on role meal_app is 'Least-privilege runtime role for the Meal Note Next.js server';
