-- The modules of OneJur for the firm (parity ID-044, PX-007): in the catalog's order, what each covers, whether it is out,
-- and since when the firm has it, when it does. Nothing is bought here: the operator gives it (D8).
create or replace function api.my_modules()
returns table (key text, name text, covers text, state text, given_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.key, m.name, m.covers, m.state, f.given_at
  from ref.modules m
  left join core.firm_modules f on f.module_key = m.key and f.org_id = private.firm()
  where private.firm() is not null and private.aal_ok()
  order by m.position, m.key
$$;
