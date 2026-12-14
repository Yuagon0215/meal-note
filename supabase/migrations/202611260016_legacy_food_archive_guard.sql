-- Reject legacy archive transactions before they can delete favorites or template
-- rows. Only the new data-preserving repository can mark this exact food in the
-- current transaction. This is a compatibility marker, not an authorization rule.
create function public.guard_legacy_food_archive() returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $$
begin
  if current_setting('mealnote.food_trash_id', true) is distinct from new.id::text then
    raise exception 'Legacy food archive is disabled; reload Meal Note before retrying.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_legacy_food_archive() from public, anon, authenticated;

create trigger guard_legacy_food_archive
before update of deleted_at on public.foods
for each row
when (old.source_type = 'USER' and old.deleted_at is null and new.deleted_at is not null)
execute function public.guard_legacy_food_archive();
