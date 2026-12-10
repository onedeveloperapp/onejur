-- Who manages the firm account, or decides for it, answers the support's request "not now" (parity OP-019): the
-- request closes, the line of attention goes, and the operator's dossier reads it declined. Returns declined, or
-- unchanged when no request was open.
create or replace function api.decline_support_request() returns text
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
  update ops.support_requests r
  set closed_at = now(), outcome = 'declined', closed_by = auth.uid()
  where r.org_id = firm and r.closed_at is null
  returning r.id into closed;
  perform private.attention_close('core.support_request', firm, 'firm', firm::text);
  if closed is null then
    return 'unchanged';
  end if;
  perform private.record_audit('support.request_declined', firm, 'support_request', closed::text, '{}'::jsonb);
  return 'declined';
end
$$;
