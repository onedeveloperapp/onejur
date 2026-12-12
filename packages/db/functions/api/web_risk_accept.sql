-- Who manages the firm account accepts the risk of WhatsApp Web for the process notices, or takes the acceptance back
-- (D34, D55, 2026-12-12): with it, the notices of a case (only the kinds notice.*) go out of the 24 hours a client's
-- message opens, through a number of WhatsApp Web; recorded in the firm and in the audit. Accepting wakes the cases
-- that owed a notice the window held.
create or replace function api.web_risk_accept(p_accept boolean) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(p_accept, false) then
    insert into msg.web_risks (org_id, accepted_by, version) values (firm, auth.uid(), '2026-12-12')
    on conflict (org_id) do nothing;
    if found then
      perform private.record_audit('msg.web_risk_accepted', firm, 'firm', firm::text, jsonb_build_object('version', '2026-12-12'));
      perform private.enqueue('ops.reconcile', 'msg.client_notice');
    end if;
  else
    delete from msg.web_risks w where w.org_id = firm;
    if found then
      perform private.record_audit('msg.web_risk_withdrawn', firm, 'firm', firm::text, '{}'::jsonb);
    end if;
  end if;
  return coalesce(p_accept, false);
end
$$;
