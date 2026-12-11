-- A person of the firm cancels a request to sign (parity CA-049): one reserved, open, or uncertain, with the reason;
-- the provider is told by docs.signature_cancel, so its addresses stop working. The paper stays issued, to be sent
-- again. With the second factor, never in a support visit. Returns cancelled; raises signature_not_found,
-- signature_ended or reason_required.
create or replace function api.signature_cancel(p_envelope uuid, p_reason text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  e docs.signature_envelopes;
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
  select * into e from docs.signature_envelopes x where x.id = p_envelope and x.org_id = v_firm for update;
  if not found then
    raise exception 'signature_not_found' using errcode = 'P0002';
  end if;
  if e.state = 'cancelled' then
    return 'cancelled';
  end if;
  if e.state not in ('reserved', 'open', 'uncertain') then
    raise exception 'signature_ended' using errcode = '22023';
  end if;
  perform private.signature_end(e.id, auth.uid(), v_reason);
  perform private.record_audit('docs.signature_cancelled', e.org_id, 'signature_envelope', e.id::text,
    jsonb_build_object('paper', e.paper_id, 'was', e.state));
  return 'cancelled';
end
$$;
