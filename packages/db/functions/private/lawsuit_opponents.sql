-- Every opposing party of a lawsuit, in order (the user, 2026-12-17): the first, kept in opponent_name and
-- opponent_doc, then the others of other_opponents; each with its name and its CPF or CNPJ, digits only. Empty when
-- the lawsuit names none.
create or replace function private.lawsuit_opponents(p_name text, p_doc text, p_others jsonb) returns jsonb
language sql immutable set search_path = ''
as $$
  select case when p_name is null and p_doc is null then '[]'::jsonb
              else jsonb_build_array(jsonb_build_object('name', p_name, 'doc', p_doc)) end
         || case when jsonb_typeof(p_others) = 'array' then p_others else '[]'::jsonb end
$$;
