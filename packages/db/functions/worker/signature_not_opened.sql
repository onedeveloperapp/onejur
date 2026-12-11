-- An envelope the provider did not take (parity CA-049): uncertain when the opening got no answer, so nobody knows
-- whether the provider has it and a person decides (never opened again by itself); failed with a short code when the
-- provider refused it. Only from reserved: answers its new state, or gone.
create or replace function worker.signature_not_opened(p_envelope uuid, p_state text, p_problem text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e docs.signature_envelopes;
begin
  if p_state not in ('uncertain', 'failed') then
    raise exception 'state_invalid' using errcode = '22023';
  end if;
  select * into e from docs.signature_envelopes x where x.id = p_envelope and x.state = 'reserved' for update;
  if not found then
    return 'gone';
  end if;
  update docs.signature_envelopes set state = p_state, state_since = now(),
    problem = case when p_state = 'failed' then coalesce(p_problem, 'provider_refused') end
  where id = e.id;
  perform private.record_event('case', e.case_id::text, e.org_id, 'case.signature_not_sent',
    jsonb_build_object('envelope', e.id, 'paper', e.paper_id, 'state', p_state, 'problem', p_problem));
  perform private.enqueue('cases.state', e.case_id::text, e.org_id);
  return p_state;
end
$$;
