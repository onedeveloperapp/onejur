-- The firm's signature account (parity CA-050): the newest of its connected accounts at a signature platform
-- (signature.zapsign, signature.d4sign, or signature.simulador, the development stand-in, only while the operator keeps
-- the firm's simulators on), as the method an envelope is opened by and the connection whose token opens it. None while
-- the firm has none connected.
create or replace function private.signature_account(p_org uuid)
returns table (connection_id uuid, method text)
language sql stable security definer set search_path = ''
as $$
  select c.id, substr(c.provider, 11)
  from core.connections c
  where c.org_id = p_org and c.owner_id is null and c.status = 'connected'
    and (c.provider in ('signature.zapsign', 'signature.d4sign')
         or (c.provider = 'signature.simulador' and private.firm_stand_ins(p_org)))
  order by c.connected_at desc nulls last, c.created_at desc
  limit 1
$$;
