-- Who manages the firm account, or decides for it, ends the support's access at any moment (parity OP-018). A visit
-- going on keeps its own minutes and still writes nothing. Returns ended, or unchanged when the support could not
-- come in anyway.
create or replace function api.end_support_access() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  duty core.firm_function := private.firm_function();
  closed uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if not (mine in ('owner', 'admin') or duty = 'socio') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update core.support_authorizations a
  set ended_at = least(now(), a.ends_at), ended_by = auth.uid()
  where a.org_id = firm and a.ended_at is null
  returning case when a.ends_at > now() then a.id end into closed;
  if closed is null then
    return 'unchanged';
  end if;
  perform private.record_audit('support.access_ended', firm, 'support_authorization', closed::text, '{}'::jsonb);
  return 'ended';
end
$$;
