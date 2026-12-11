-- The predicate of core.setup_signer (the hourly check of attention), from the setups' one source (private.setup_owed).
create or replace function private.attention_setup_signer() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select * from private.setup_due('core.setup_signer')
$$;
