-- The return from the PSC (parity TB-074): the authorization in course that the state names, only for the same person
-- and within its ten minutes, taken once; with the CPF they declared and whether the firm runs on its simulators (the
-- user, 2026-12-16). Null otherwise.
create or replace function api.psc_pending_take(p_state text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p core.psc_pending;
begin
  delete from core.psc_pending x
  where x.state_hash = sha256(convert_to(coalesce(p_state, ''), 'UTF8')) and x.user_id = auth.uid()
  returning * into p;
  if p.state_hash is null or p.expires_at < now() or p.org_id is distinct from private.firm() then
    return null;
  end if;
  return jsonb_build_object('org_id', p.org_id, 'connection', p.connection_id, 'provider', p.provider,
    'verifier', p.verifier, 'cpf', (select l.cpf from core.lawyer_cpfs l where l.user_id = p.user_id),
    'base_url', (select r.base_url from ref.psc_providers r where r.slug = p.provider),
    'hash_encoding', (select r.hash_encoding from ref.psc_providers r where r.slug = p.provider),
    'token_body', (select r.token_body from ref.psc_providers r where r.slug = p.provider),
    'stand_ins', private.firm_stand_ins(p.org_id));
end
$$;
