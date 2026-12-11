-- The predicate of core.my_whatsapp (the hourly check of attention), from the setups' one source (private.setup_owed).
create or replace function private.attention_my_whatsapp() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select * from private.setup_due('core.my_whatsapp')
$$;
