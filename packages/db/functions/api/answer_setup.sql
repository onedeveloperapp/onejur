-- Who manages the firm account answers the firm's setup (parity ID-027): finished, or set aside for later ("Continuar
-- depois"); the home opens from then on, and what is still owed shows in its list and the bell. Their own setup is
-- answered with it. On the record once. Returns changed or unchanged.
create or replace function api.answer_setup() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  uid uuid := auth.uid();
  v_org uuid;
begin
  if uid is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if mine is null or mine not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update core.memberships set setup_answered_at = now()
  where user_id = uid and org_id = firm and setup_answered_at is null;
  update core.firms set setup_answered_at = now(), setup_answered_by = uid
  where id = firm and setup_answered_at is null
  returning id into v_org;
  perform private.setup_refresh(firm);
  if v_org is null then
    return 'unchanged';
  end if;
  perform private.record_audit('core.setup_answered', firm, 'firm', firm::text, '{}'::jsonb);
  return 'changed';
end
$$;
