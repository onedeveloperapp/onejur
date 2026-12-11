-- A person of the firm cancels a paper of a case (parity CA-047): it stays cancelled, and OneJur never writes it
-- again for that person in that case, and the version it had issued is withdrawn with the same reason, so its code
-- says so, and a request to sign it still alive is cancelled. With the reason, the second factor, never in a support visit. Returns cancelled.
create or replace function api.paper_cancel(p_paper uuid, p_reason text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  x docs.case_papers;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if auth.uid() is null then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) not between 3 and 400 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  select * into x from docs.case_papers p where p.id = p_paper and p.org_id = v_firm for update;
  if not found then
    raise exception 'paper_not_found' using errcode = 'P0002';
  end if;
  if x.state = 'cancelled' then
    return 'cancelled';
  end if;
  update docs.case_papers set state = 'cancelled', missing = null, problem = null, cancelled_by = auth.uid(),
    cancelled_at = now(), cancel_reason = v_reason, state_since = now()
  where id = x.id;
  -- A request to sign it still alive ends with it, and the provider is told (parity CA-049).
  perform private.signature_end(e.id, auth.uid(), v_reason)
  from docs.signature_envelopes e where e.paper_id = x.id and e.state in ('reserved', 'open', 'uncertain');
  -- An issued paper the firm cancels is withdrawn: its code then says so to whoever checks it (/verificar).
  update docs.issued_documents set state = 'revoked', revoked_at = now(), revoked_by = auth.uid(),
    revoke_reason = v_reason
  where id = x.document_id and state = 'issued';
  perform private.record_audit('docs.paper_cancelled', x.org_id, 'case_paper', x.id::text,
    jsonb_build_object('kind', x.kind, 'was', x.state));
  perform private.record_event('case', x.case_id::text, x.org_id, 'case.paper_cancelled',
    jsonb_build_object('paper', x.id, 'kind', x.kind));
  perform private.enqueue('cases.state', x.case_id::text, x.org_id);
  return 'cancelled';
end
$$;
