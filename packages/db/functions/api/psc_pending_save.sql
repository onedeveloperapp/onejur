-- The lawyer's authorization in course at a PSC (parity TB-074): the connection of their own cloud signature, the
-- state's hash that will match the PSC's answer and the PKCE verifier, kept ten minutes on the server. An older one of
-- the same person goes. Answers the PSC's row, the CPF they declared and whether the firm runs on its simulators (the
-- user, 2026-12-16), which says whether the PSC's stand-in plays it.
create or replace function api.psc_pending_save(p_connection uuid, p_provider text, p_state text, p_verifier text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
begin
  if not exists (select 1 from core.connections c where c.id = p_connection and c.org_id = firm
                 and c.owner_id = auth.uid() and c.custody = 'cloud_signature' and c.provider = 'psc.' || p_provider) then
    raise exception 'connection_not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from ref.psc_providers p where p.slug = p_provider and p.active) then
    raise exception 'psc_unknown' using errcode = '22023';
  end if;
  if not exists (select 1 from core.lawyer_cpfs l where l.user_id = auth.uid()) then
    raise exception 'cpf_missing' using errcode = '22023';
  end if;
  delete from core.psc_pending where user_id = auth.uid() or expires_at < now();
  insert into core.psc_pending (state_hash, org_id, user_id, connection_id, provider, verifier)
  values (sha256(convert_to(p_state, 'UTF8')), firm, auth.uid(), p_connection, p_provider, p_verifier);
  return (select jsonb_build_object('cpf', (select l.cpf from core.lawyer_cpfs l where l.user_id = auth.uid()),
                                    'provider', r.slug, 'base_url', r.base_url, 'hash_encoding', r.hash_encoding,
                                    'token_body', r.token_body, 'stand_ins', private.firm_stand_ins(firm))
          from ref.psc_providers r where r.slug = p_provider);
end
$$;
