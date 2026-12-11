-- Before a connection is written (core.connections; parity ID-058): the details kept beside the token are no place for
-- a lawyer's credential, under any name or depth, and the row says when it last changed.
create or replace function private.connections_guard() returns trigger
language plpgsql
as $$
begin
  if private.jsonb_has_credential_key(new.metadata) then
    raise exception 'credential_field' using errcode = '22023';
  end if;
  new.updated_at := now();
  return new;
end
$$;
