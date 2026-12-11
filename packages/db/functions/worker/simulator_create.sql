-- The signature platform's stand-in, the worker's side (SIGNATURES_SIMULATOR, parity CA-049): what a vendor keeps of
-- an envelope it was sent. simulator_create keeps the PDF and the signers and answers the stand-in's id;
-- simulator_read gives the status and each signer's instant; simulator_pdf the PDF as it would come back signed;
-- simulator_cancel ends one still pending. The worker never calls them in production (its provider refuses there).
create or replace function worker.simulator_create(p_org uuid, p_external text, p_title text, p_signers text[],
  p_pdf bytea) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id text := 'sim_' || replace(replace(rtrim(encode(extensions.gen_random_bytes(18), 'base64'), '='), '+', '-'), '/', '_');
begin
  if p_signers is null or cardinality(p_signers) = 0 then
    raise exception 'signers_missing' using errcode = '22023';
  end if;
  insert into docs.simulated_envelopes (id, org_id, external_id, title, signers, pdf)
  values (v_id, p_org, p_external, p_title,
          (select jsonb_agg(jsonb_build_object('name', n, 'signed_at', null) order by i)
           from unnest(p_signers) with ordinality as u(n, i)),
          p_pdf);
  return v_id;
end
$$;
