-- What an X-ray reads (parity TB-035): the registration and the days, for one asked, and whether a firm's setup asked
-- it (its areas are then proposed), with the firm, whose simulators say where it reads (the user, 2026-12-16).
create or replace function worker.xray_target(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('uf', x.uf, 'number', x.number, 'since', private.brasilia_today() - x.days,
                            'until', private.brasilia_today(), 'firm', x.org_id is not null, 'org_id', x.org_id)
  from ops.djen_xrays x where x.id = p_id and x.state = 'asked'
$$;
