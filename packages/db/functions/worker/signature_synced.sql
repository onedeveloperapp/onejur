-- What the provider says of an open envelope, read again (parity CA-049, CA-050): when it was read, each signer's
-- signing instant as the provider gives it (by position), and a refusal or a deadline passed ending it, never
-- signed. Answers pending, signed (its PDF is due: worker.signature_signed keeps it), refused, expired, or gone for
-- one no longer open.
create or replace function worker.signature_synced(p_envelope uuid, p_status text, p_signed_at text[]) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e docs.signature_envelopes;
begin
  if p_status not in ('pending', 'signed', 'refused', 'expired') then
    raise exception 'status_invalid' using errcode = '22023';
  end if;
  select * into e from docs.signature_envelopes x where x.id = p_envelope and x.state = 'open' for update;
  if not found then
    return 'gone';
  end if;
  update docs.signature_envelopes set
    checked_at = now(),
    signers = (select coalesce(jsonb_agg(s || jsonb_build_object('signed_at',
                                 coalesce(s ->> 'signed_at', nullif(p_signed_at[n], ''))) order by n), '[]'::jsonb)
               from jsonb_array_elements(e.signers) with ordinality as t(s, n)),
    state = case when p_status in ('refused', 'expired') then p_status else state end,
    state_since = case when p_status in ('refused', 'expired') then now() else state_since end
  where id = e.id;
  if p_status in ('refused', 'expired') then
    perform private.record_event('case', e.case_id::text, e.org_id, 'case.signature_' || p_status,
      jsonb_build_object('envelope', e.id, 'paper', e.paper_id));
    perform private.enqueue('cases.state', e.case_id::text, e.org_id);
  end if;
  return p_status;
end
$$;
