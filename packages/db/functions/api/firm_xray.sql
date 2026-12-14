-- What OneJur read of the DJEN for the firm's setup (parity TB-035): for each registration read in the last day, its
-- state, how many lawsuits and the areas they tell; counts only, for the firm's own people.
create or replace function api.firm_xray() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('uf', x.uf, 'number', x.number, 'state', x.state,
                                               'lawsuits', (x.counts ->> 'lawsuits')::int,
                                               'areas', coalesce(x.areas, '[]'::jsonb))
                            order by x.asked_at), '[]'::jsonb)
  from ops.djen_xrays x
  where x.org_id = private.firm() and private.firm() is not null and x.asked_at > now() - interval '1 day'
$$;
