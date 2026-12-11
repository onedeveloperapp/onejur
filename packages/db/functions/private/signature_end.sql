-- A request to sign cancelled (parity CA-049): by a person, or with the paper it carries; on the case's timeline, the
-- provider told by docs.signature_cancel where it has the envelope, and the case's state asked again. Only one still
-- reserved, open or uncertain; answers whether it ended one.
create or replace function private.signature_end(p_envelope uuid, p_by uuid, p_reason text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e docs.signature_envelopes;
begin
  update docs.signature_envelopes x set state = 'cancelled', cancelled_by = p_by, cancelled_at = now(),
    cancel_reason = p_reason, state_since = now()
  where x.id = p_envelope and x.state in ('reserved', 'open', 'uncertain')
  returning * into e;
  if not found then
    return false;
  end if;
  if e.provider_id is not null then
    perform private.enqueue('docs.signature_cancel', e.id::text, e.org_id);
  end if;
  perform private.record_event('case', e.case_id::text, e.org_id, 'case.signature_cancelled',
    jsonb_build_object('envelope', e.id, 'paper', e.paper_id));
  perform private.enqueue('cases.state', e.case_id::text, e.org_id);
  return true;
end
$$;
