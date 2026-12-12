-- The open cases the attendant's test phone may be written as the client of (parity AT-038): the firm's newest thirty,
-- each with its number, its area and its client's first name. For who manages the firm or a sócio; empty otherwise.
create or replace function api.attendant_test_cases() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'number', x.number, 'area', x.area, 'client', x.client)
                            order by x.opened_at desc), '[]'::jsonb)
  from (
    select k.id, k.number, k.opened_at, a.name as area,
           (select split_part(btrim(p.full_name), ' ', 1) from cases.parties y join core.people p on p.id = y.person_id
            where y.case_id = k.id and y.role = 'author' order by y.position, y.added_at limit 1) as client
    from cases.cases k left join core.firm_areas a on a.id = k.area_id
    where private.attendant_manager() and k.org_id = private.firm() and k.stage not in ('closed', 'refused')
    order by k.opened_at desc limit 30
  ) x
$$;
