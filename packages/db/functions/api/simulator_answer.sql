-- A signer answers on the stand-in's page (SIGNATURES_SIMULATOR, parity CA-072): signs at their position (the envelope
-- is signed once every signer has) or refuses (it ends refused); then the stand-in calls back as a vendor's webhook
-- would, enqueuing docs.signature_sync for the envelope that carries it, which reads it again as it reads ZapSign.
-- Raises simulated_not_found, simulated_ended, position_invalid, or simulator_off for a firm whose simulators the
-- operator turned off (the user, 2026-12-16). Answers the stand-in's status.
create or replace function api.simulator_answer(p_id text, p_position int, p_answer text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s docs.simulated_envelopes;
  v_signers jsonb;
  v_status text;
  e record;
begin
  if p_answer not in ('sign', 'refuse') then
    raise exception 'answer_invalid' using errcode = '22023';
  end if;
  select * into s from docs.simulated_envelopes x where x.id = p_id for update;
  if not found then
    raise exception 'simulated_not_found' using errcode = 'P0002';
  end if;
  if not private.firm_stand_ins(s.org_id) then
    raise exception 'simulator_off' using errcode = '42501';
  end if;
  if s.status <> 'pending' then
    raise exception 'simulated_ended' using errcode = '22023';
  end if;
  if p_position is null or p_position < 1 or p_position > jsonb_array_length(s.signers) then
    raise exception 'position_invalid' using errcode = '22023';
  end if;
  if p_answer = 'refuse' then
    v_signers := s.signers;
    v_status := 'refused';
  else
    select jsonb_agg(case when n = p_position and x ->> 'signed_at' is null
                          then x || jsonb_build_object('signed_at', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
                          else x end order by n)
      into v_signers
    from jsonb_array_elements(s.signers) with ordinality as t(x, n);
    v_status := case when not exists (select 1 from jsonb_array_elements(v_signers) y where y ->> 'signed_at' is null)
                     then 'signed' else 'pending' end;
  end if;
  update docs.simulated_envelopes set signers = v_signers, status = v_status where id = s.id;
  for e in select x.id, x.org_id from docs.signature_envelopes x
           where x.method = 'simulador' and x.provider_id = s.id and x.state = 'open'
  loop
    perform private.enqueue('docs.signature_sync', e.id::text, e.org_id);
  end loop;
  return v_status;
end
$$;
