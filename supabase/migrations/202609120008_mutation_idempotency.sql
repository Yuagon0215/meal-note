alter table foods add column creation_request_id uuid;
create unique index foods_owner_creation_request_unique on foods(owner_user_id, creation_request_id)
  where owner_user_id is not null and creation_request_id is not null;

alter table meal_items add column creation_request_id uuid;
create unique index meal_items_user_creation_request_unique on meal_items(user_id, creation_request_id)
  where creation_request_id is not null;
