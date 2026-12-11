-- The predicate of core.setup_office (the hourly check of attention), from the setups' one source (private.setup_owed).
create or replace function private.attention_setup_office() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select * from private.setup_due('core.setup_office')
$$;
