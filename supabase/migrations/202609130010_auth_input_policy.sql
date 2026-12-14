alter table users drop constraint users_username_check;
alter table users drop constraint users_normalized_username_check;

alter table users add constraint users_username_check
  check (username ~ '^[A-Za-z0-9._-]{2,32}$');
alter table users add constraint users_normalized_username_check
  check (normalized_username ~ '^[a-z0-9._-]{2,32}$');
