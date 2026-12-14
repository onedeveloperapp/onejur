-- What came of the check of a court login (parity TB-088): taken by the court, or refused or blocked there; a refused
-- login ends its custody at once, and its lawyer is told to give it again.
create or replace function worker.login_checked(p_connection uuid, p_outcome text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
begin
  select * into c from core.connections x where x.id = p_connection and x.custody = 'court_login' for update;
  if not found or p_outcome not in ('verified', 'refused', 'blocked') then
    return 'not_found';
  end if;
  update core.connections set court_checked_at = now(), court_check = p_outcome where id = c.id;
  if p_outcome <> 'verified' then
    perform private.custody_end(c.id, 'court_' || p_outcome, null);
    perform private.notify(c.owner_id, c.org_id, 'protocolo',
      case when p_outcome = 'refused' then 'tribunais.bell.login_refused' else 'tribunais.bell.login_blocked' end,
      'login_check:' || c.id::text || ':' || extract(epoch from now())::bigint::text, '{}'::jsonb, '/protocolo');
  end if;
  perform private.record_audit('filing.login_checked', c.org_id, 'connection', c.id::text,
    jsonb_build_object('outcome', p_outcome));
  return p_outcome;
end
$$;
