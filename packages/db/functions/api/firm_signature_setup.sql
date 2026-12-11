-- How the firm's papers go to be signed (parity CA-049, CA-050), for the case's card: the method of its connected
-- signature account, if any; whether OneJur sends them alone or a person asks (the decision send_signature_papers);
-- and whether the reader may connect an account (who manages the firm account). For a person of the firm at aal2.
create or replace function api.firm_signature_setup() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'method', (select a.method from private.signature_account(private.firm()) a),
    'mode', (select m.mode from private.autonomy_mode(private.firm(), 'send_signature_papers') m),
    'can_connect', private.firm_role()::text in ('owner', 'admin'))
  where private.firm() is not null and private.aal_ok()
$$;
