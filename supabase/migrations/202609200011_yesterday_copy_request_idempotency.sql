alter table meal_copy_operations add column id uuid default gen_random_uuid();
alter table meal_copy_operations alter column id set not null;
alter table meal_copy_operations add column legacy_blocked boolean not null default false;
create unique index meal_copy_operations_id_unique on meal_copy_operations(id);
grant update(created_at, legacy_blocked) on meal_copy_operations to meal_app;

create table meal_copy_requests (
  user_id uuid not null references users(id) on delete cascade,
  request_id uuid not null,
  source_date date not null,
  target_date date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'supplement', 'other')),
  created_at timestamptz not null default now(),
  primary key (user_id, request_id),
  check (target_date = source_date + 1)
);

alter table meal_copy_requests enable row level security;
revoke all on meal_copy_requests from public, anon, authenticated;
grant select, insert, delete on meal_copy_requests to meal_app;
create policy meal_app_meal_copy_requests_access on meal_copy_requests for all to meal_app using (true) with check (true);

alter table meal_items add column copy_operation_id uuid
  references meal_copy_operations(id) on delete set null;

-- The original copy inserted its operation marker and meal rows in one
-- transaction, so PostgreSQL's stable now() gives them the same created_at.
-- Link only those exact rows; unrelated destination rows stay independent.
update meal_items i set copy_operation_id = o.id
from meal_copy_operations o
where i.user_id = o.user_id
  and i.eaten_on = o.target_date
  and i.meal_type = o.meal_type
  and i.created_at = o.created_at
  and i.copy_operation_id is null;

-- If legacy data lacks an exact timestamp match, stay conservative instead of
-- risking duplicate rows. Once that destination meal is empty, retry is safe.
update meal_copy_operations o set legacy_blocked =
  not exists (select 1 from meal_items i where i.copy_operation_id = o.id)
  and exists (
    select 1 from meal_items i
    where i.user_id = o.user_id and i.eaten_on = o.target_date and i.meal_type = o.meal_type
  );

create index meal_items_copy_operation_idx on meal_items(copy_operation_id)
  where copy_operation_id is not null;
