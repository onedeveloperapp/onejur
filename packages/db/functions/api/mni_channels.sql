-- The courts whose channel for machines is open to OneJur, and the firm's MNI credential at each (the owner,
-- 2026-12-15, D53): what kind it is, until when, when it was last used, and whether this person may give or end it
-- (who manages the firm account). Never a secret: the seal is in custody.secrets. Empty when no court opened one.
create or replace function api.mni_channels() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  manages boolean;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  manages := private.firm_role() in ('owner', 'admin');
  return jsonb_build_object('manages', manages, 'channels', coalesce((
    select jsonb_agg(jsonb_build_object(
      'court', m.court, 'system', m.system, 'confirmed', m.confirmed,
      'connection', (select jsonb_build_object('id', c.id, 'status', c.status, 'kind', c.metadata ->> 'kind',
                                               'holder', c.metadata ->> 'holder', 'cnpj', c.metadata ->> 'cnpj',
                                               'expires_at', c.expires_at, 'connected_at', c.connected_at,
                                               'last_used_at', c.last_used_at)
                     from core.connections c
                     where c.org_id = firm and c.provider = 'mni.' || lower(m.court) and c.owner_id is null
                       and c.status in ('connected', 'error', 'expired')
                     order by c.updated_at desc limit 1))
      order by m.court, m.system)
    from ref.machine_channels m where m.channel = 'mni' and m.enabled), '[]'::jsonb));
end
$$;
