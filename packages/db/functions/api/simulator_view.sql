-- The page of the signature platform's stand-in (SIGNATURES_SIMULATOR, parity CA-072): what a signer reads on the
-- vendor's page, the document's title, the firm that sent it, where it stands and who signed. Called by the app's
-- server role, which serves the page only outside production. Null for an id it does not know, or of a firm whose
-- simulators the operator turned off (the user, 2026-12-16).
create or replace function api.simulator_view(p_id text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('title', s.title, 'status', s.status, 'firm', f.name, 'signers', s.signers)
  from docs.simulated_envelopes s join core.firms f on f.id = s.org_id
  where s.id = p_id and private.firm_stand_ins(s.org_id)
$$;
