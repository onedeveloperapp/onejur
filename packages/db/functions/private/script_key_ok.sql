-- A key of an area's script (parity ID-036): a few plain letters, numbers and underscores.
create or replace function private.script_key_ok(p_value jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_typeof(p_value) = 'string' and (p_value #>> '{}') ~ '^[a-z0-9_]{2,40}$', false)
$$;
