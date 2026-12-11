-- The signature platform's stand-in (SIGNATURES_SIMULATOR): see worker.simulator_create.
create or replace function worker.simulator_read(p_id text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', s.id, 'external_id', s.external_id, 'status', s.status, 'signers', s.signers)
  from docs.simulated_envelopes s where s.id = p_id
$$;
