-- The operator asks a firm to let OneJur's support in (parity OP-019; D41), at aal2, with a reason of 8 to 300
-- characters the firm reads. Refused while the firm already lets the support in. A new request closes the open one
-- (replaced). Who manages the firm account, or decides for it, finds it waiting for them and by e-mail, through the
-- job core.support_request (the operator writes nothing in a firm's name: no firm of their own). Returns its id.
create or replace function admin.request_support_access(p_firm uuid, p_reason text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  reason text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
  made uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if char_length(reason) not between 8 and 300 then
    raise exception 'request_reason_invalid' using errcode = '22023';
  end if;
  if not exists (select 1 from core.firms f where f.id = p_firm) then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from core.support_authorizations a
    where a.org_id = p_firm and a.ended_at is null and a.ends_at > now()
  ) then
    raise exception 'support_already_allowed' using errcode = '22023';
  end if;
  update ops.support_requests r
  set closed_at = now(), outcome = 'replaced', closed_by = auth.uid()
  where r.org_id = p_firm and r.closed_at is null;
  insert into ops.support_requests (org_id, operator_id, reason)
  values (p_firm, auth.uid(), reason)
  returning id into made;
  perform private.record_audit('support.access_requested', p_firm, 'support_request', made::text,
    jsonb_build_object('reason', reason));
  perform private.enqueue('core.support_request', made::text, null, '{}'::jsonb);
  return made;
end
$$;
