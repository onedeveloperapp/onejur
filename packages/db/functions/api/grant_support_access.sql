-- Who manages the firm account, or decides for it (a sócio), lets OneJur's support in (parity OP-018): for 1 hour up
-- to the most the platform allows (support_access_max_hours, 168), with a note of up to 300 characters, at aal2. A new
-- authorization closes the open one. Its end is a kept instant: core.support_access_lapse closes the row then. The
-- support's card moves by the table's own mark (suporte). It answers the support's open request (OP-019). Returns its
-- end.
create or replace function api.grant_support_access(p_hours integer, p_note text) returns timestamptz
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  mine core.firm_role := private.firm_role();
  duty core.firm_function := private.firm_function();
  note text := btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g'));
  most integer := coalesce(((select private.knobs()) ->> 'support_access_max_hours')::integer, 168);
  until timestamptz;
  made uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if not (mine in ('owner', 'admin') or duty = 'socio') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_hours is null or p_hours not between 1 and most then
    raise exception 'hours_invalid' using errcode = '22023';
  end if;
  if char_length(note) > 300 then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  update core.support_authorizations a
  set ended_at = least(now(), a.ends_at), ended_by = case when a.ends_at > now() then auth.uid() end
  where a.org_id = firm and a.ended_at is null;
  until := now() + make_interval(hours => p_hours);
  insert into core.support_authorizations (org_id, granted_by, note, ends_at)
  values (firm, auth.uid(), note, until)
  returning id into made;
  perform private.record_audit('support.access_granted', firm, 'support_authorization', made::text,
    jsonb_build_object('hours', p_hours));
  perform private.enqueue('core.support_access_lapse', made::text, firm, '{}'::jsonb, until);
  -- The support's request, if one was open, is answered: it closes, and its line of attention goes.
  update ops.support_requests r
  set closed_at = now(), outcome = 'granted', closed_by = auth.uid()
  where r.org_id = firm and r.closed_at is null;
  perform private.attention_close('core.support_request', firm, 'firm', firm::text);
  return until;
end
$$;
