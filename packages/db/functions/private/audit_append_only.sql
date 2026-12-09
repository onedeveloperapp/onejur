-- The trail only grows: no update ever, and a delete only inside an erasure the worker runs (app.erasure = on),
-- which also lets a firm's removal take its events with it.
create or replace function private.audit_append_only() returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'audit_append_only' using errcode = '42501';
  end if;
  if current_setting('app.erasure', true) is distinct from 'on' then
    raise exception 'audit_append_only' using errcode = '42501';
  end if;
  return old;
end
$$;
