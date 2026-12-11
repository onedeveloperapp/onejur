-- How the last call with a connection went (parity ID-058). A failure moves it to error with a short code (the token
-- revoked at the vendor, a permission taken away); a success after a failure brings it back. Recorded only when the
-- state changes, so a busy account does not flood the trail. Answers the connection's status, or the refusal's code.
create or replace function worker.vault_report(p_org uuid, p_connection uuid, p_ok boolean, p_error text default null)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c core.connections;
  code text := nullif(btrim(coalesce(p_error, '')), '');
begin
  if p_ok is null or (not p_ok and (code is null or code !~ '^[a-z][a-z0-9_]{1,63}$')) then
    raise exception 'error_code_invalid' using errcode = '22023';
  end if;
  select * into c from core.connections x where x.id = p_connection and x.org_id = p_org for update;
  if c.id is null then
    return 'not_found';
  end if;
  if c.status not in ('connected', 'error') then
    return c.status;
  end if;
  if p_ok then
    if c.status = 'error' then
      update core.connections x set status = 'connected', last_error = null where x.id = c.id;
      perform private.record_audit('core.connection_recovered', c.org_id, 'connection', c.id::text,
        jsonb_build_object('provider', c.provider));
    end if;
    return 'connected';
  end if;
  if c.status <> 'error' or c.last_error is distinct from code then
    update core.connections x set status = 'error', last_error = code where x.id = c.id;
    perform private.record_audit('core.connection_failed', c.org_id, 'connection', c.id::text,
      jsonb_build_object('provider', c.provider, 'error_code', code));
  end if;
  return 'error';
end
$$;
