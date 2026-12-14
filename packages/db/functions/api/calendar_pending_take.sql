-- The return from Google (parity TB-055): the connection in course that the state names, only for the same person and
-- within its ten minutes, taken once. Returns the firm, or null.
create or replace function api.calendar_pending_take(p_state text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p core.calendar_pending;
begin
  delete from core.calendar_pending x
  where x.state_hash = sha256(convert_to(coalesce(p_state, ''), 'UTF8')) and x.user_id = auth.uid()
  returning * into p;
  if p.state_hash is null or p.expires_at < now() or p.org_id is distinct from private.firm() then
    return null;
  end if;
  return p.org_id;
end
$$;
