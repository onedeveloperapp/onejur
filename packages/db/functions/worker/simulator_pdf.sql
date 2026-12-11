-- The signature platform's stand-in (SIGNATURES_SIMULATOR): see worker.simulator_create.
create or replace function worker.simulator_pdf(p_id text) returns bytea
language sql stable security definer set search_path = ''
as $$
  select s.pdf from docs.simulated_envelopes s where s.id = p_id
$$;
