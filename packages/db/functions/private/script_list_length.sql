-- The length of a list of an area's script (parity ID-036): 0 for none, -1 for one that is not a list.
create or replace function private.script_list_length(p_value jsonb) returns integer
language sql immutable set search_path = ''
as $$
  select case when p_value is null or p_value = 'null'::jsonb then 0
              when jsonb_typeof(p_value) = 'array' then jsonb_array_length(p_value)
              else -1 end
$$;
