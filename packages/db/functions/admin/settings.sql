-- The platform's configuration for the operator's console (parity OP-025): each key with its value, and who changed it
-- last and when. Never a secret: none is kept in ref.settings.
create or replace function admin.settings()
returns table (key text, value jsonb, updated_by_name text, updated_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return query
  select s.key, s.value, p.display_name, case when s.updated_by is not null then s.updated_at end
  from ref.settings s left join core.profiles p on p.id = s.updated_by
  order by s.key;
end
$$;
