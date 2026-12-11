-- True when any key of the value, at any depth, is a credential's name (private.is_credential_name).
create or replace function private.jsonb_has_credential_key(p_value jsonb) returns boolean
language sql immutable
as $$
  select exists (
    select 1
    from jsonb_path_query(coalesce(p_value, '{}'::jsonb), 'strict $.**') as item
    cross join lateral jsonb_object_keys(case when jsonb_typeof(item) = 'object' then item else '{}'::jsonb end) as key
    where private.is_credential_name(key)
  )
$$;
