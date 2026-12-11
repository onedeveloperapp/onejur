-- A text of an area's script within its size (parity ID-036): of one line, or of many for a long one (fees, doubts),
-- never with another control character.
create or replace function private.script_text_ok(p_value jsonb, p_least integer, p_most integer,
  p_lines boolean default false) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(p_value) = 'string'
    and char_length(btrim(p_value #>> '{}')) between p_least and p_most
    and (case when p_lines then replace(replace(p_value #>> '{}', chr(10), ' '), chr(13), ' ')
              else p_value #>> '{}' end) !~ '[[:cntrl:]]',
    false)
$$;
