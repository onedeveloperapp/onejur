-- What an X-ray reads (parity TB-035): the registration and the days, for one asked.
create or replace function worker.xray_target(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('uf', x.uf, 'number', x.number, 'since', private.brasilia_today() - x.days,
                            'until', private.brasilia_today())
  from ops.djen_xrays x where x.id = p_id and x.state = 'asked'
$$;
