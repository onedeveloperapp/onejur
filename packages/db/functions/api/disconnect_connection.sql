-- Who manages the firm account ends an account of the firm at a vendor (parity ID-045), at aal2: its token is
-- discarded at once, so nothing can read it again, and the account shows as disconnected. One of another firm reads as
-- not found. A lawyer's custody ends by its own door (ID-059, ID-060). Returns disconnected or unchanged.
create or replace function api.disconnect_connection(p_connection uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  c core.connections;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_role() not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into c from core.connections x where x.id = p_connection and x.org_id = firm for update;
  if c.id is null or c.custody is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if c.status = 'disconnected' then
    return 'unchanged';
  end if;
  delete from custody.secrets s where s.connection_id = c.id;
  update core.connections x
  set status = 'disconnected', disconnected_by = auth.uid(), disconnected_at = now(), last_error = null
  where x.id = c.id;
  perform private.record_audit('core.connection_disconnected', firm, 'connection', c.id::text,
    jsonb_build_object('provider', c.provider));
  return 'disconnected';
end
$$;
