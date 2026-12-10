-- The modules of OneJur as one firm has them (parity OP-010): each module with whether it may be given ("em breve"
-- may not), whether the firm has it and since when.
create or replace function admin.firm_modules(p_firm uuid)
returns table (key text, name text, state text, has boolean, since timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if not exists (select 1 from core.firms f where f.id = p_firm) then
    raise exception 'firm_not_found' using errcode = 'P0002';
  end if;
  return query
  select m.key, m.name, m.state, fm.org_id is not null, fm.given_at
  from ref.modules m
  left join core.firm_modules fm on fm.module_key = m.key and fm.org_id = p_firm
  order by m.position, m.key;
end
$$;
