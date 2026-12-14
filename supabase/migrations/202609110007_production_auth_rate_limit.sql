create table auth_rate_limits (
  kind text not null check (kind in ('login', 'signup')),
  key_hash text not null,
  attempts integer not null check (attempts > 0),
  window_started_at timestamptz not null,
  blocked_until timestamptz,
  primary key (kind, key_hash)
);

create index auth_rate_limits_cleanup_idx on auth_rate_limits(window_started_at);
alter table auth_rate_limits enable row level security;
revoke all on auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on auth_rate_limits to meal_app;
create policy meal_app_auth_rate_limits_access on auth_rate_limits for all to meal_app using (true) with check (true);
