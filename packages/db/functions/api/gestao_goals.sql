-- The firm's closing goals (parity TR-056), for who reads the control (a sócio, the controladoria, who manages the firm
-- account) at aal2: each goal with its period, its area and kind of case by their names, the closings it asks and
-- those its period counts (cases.closings, the rule fechamento-v1: the day each case closed, of the goal's area and
-- kind), and when and why it was archived; the firm's areas with their kinds of case for the panel; today in
-- Brasília; whether the test cases are counted (TR-055: while the firm has no real case); and whether who reads may
-- manage them. Null for anybody else.
create or replace function api.gestao_goals() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (
    select private.firm() as id, not private.gestao_has_real_case(private.firm()) as tests
  ),
  closed as (
    select cl.closed_on, c.area_id, c.case_type
    from cases.closings cl
    join cases.cases c on c.id = cl.case_id
    cross join firm f
    where cl.org_id = f.id and cl.closed_on is not null and (f.tests or not c.is_test)
  )
  select case when (select id from firm) is null or not private.gestao_reads_control() then null else
    jsonb_build_object(
      'today', private.brasilia_today()::text,
      'tests_counted', (select tests from firm),
      'may_manage', private.gestao_manages_goals(),
      'goals', coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', g.id, 'starts_on', g.starts_on::text, 'ends_on', g.ends_on::text,
            'area_id', g.area_id, 'area', a.name, 'case_type', g.case_type,
            'case_type_name', (select x ->> 'name' from jsonb_array_elements(private.gestao_area_types(g.area_id)) x
                               where x ->> 'key' = g.case_type limit 1),
            'target', g.target,
            'closings', (select count(*)::int from closed x
                         where x.closed_on between g.starts_on and g.ends_on
                           and (g.area_id is null or x.area_id = g.area_id)
                           and (g.case_type is null or x.case_type = g.case_type)),
            'archived_at', g.archived_at, 'archive_reason', g.archive_reason)
          order by g.starts_on desc, g.ends_on desc, g.created_at desc)
        from work.closing_goals g
        left join core.firm_areas a on a.id = g.area_id
        where g.org_id = (select id from firm)), '[]'::jsonb),
      'areas', coalesce((
        select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'types', private.gestao_area_types(a.id))
                         order by a.name)
        from core.firm_areas a
        where a.org_id = (select id from firm) and a.removed_at is null), '[]'::jsonb)
    ) end
$$;
