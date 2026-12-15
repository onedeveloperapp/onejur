-- The firm's MNI credential for a court's system, where the court's channel is open to OneJur (the owner, 2026-12-15,
-- D53; parity TB-009): a connection of the firm, never of a lawyer, with its seal kept. Null when the channel is closed
-- or the firm gave no credential, and the lawyers file by their own ways.
create or replace function private.mni_connection_of(p_org uuid, p_key text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select c.id
  from ref.machine_channels m
  join core.connections c on c.org_id = p_org and c.provider = 'mni.' || lower(m.court)
    and c.custody is null and c.owner_id is null and c.status in ('connected', 'error')
  where m.channel = 'mni' and m.enabled and private.filing_system_key(m.court, m.system) = p_key
    and exists (select 1 from custody.secrets s where s.connection_id = c.id and s.scheme = 'court')
  order by c.connected_at desc nulls last
  limit 1
$$;
