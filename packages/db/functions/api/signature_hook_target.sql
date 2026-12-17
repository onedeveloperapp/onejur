-- What a signature platform's webhook is checked by (parity CA-050): for an envelope OneJur opened at that platform
-- that is still open, the SHA-256 of the secret of the firm's connection it went through (kept beside the connection
-- when it was connected, never the secret itself) and the platform's own id of it. Null otherwise: a delivery about
-- anything else is answered and forgotten. For the app's webhook routes, which have no session.
create or replace function api.signature_hook_target(p_method text, p_envelope uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('secret_sha256', c.metadata ->> 'webhook_sha256', 'provider_id', e.provider_id)
  from docs.signature_envelopes e
  join core.connections c on c.id = e.connection_id and c.org_id = e.org_id
  where e.id = p_envelope and e.method = p_method and p_method in ('zapsign', 'd4sign')
    and e.state = 'open' and c.status = 'connected' and c.owner_id is null
    and c.metadata ? 'webhook_sha256'
$$;
