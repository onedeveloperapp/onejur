-- The operator's preview of deleting an account (parity OP-016): what goes with it and, when it is refused, why
-- (private.account_deletion_facts). Only an operator at aal2; null when the account does not exist.
create or replace function admin.account_deletion(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return private.account_deletion_facts(p_user);
end
$$;
