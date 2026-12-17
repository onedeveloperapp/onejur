-- The stock of the firm's open cases by where each is (parity TR-054), for who reads the control at aal2: for each
-- column of the board (the step its rule stored, the court for a case the court has, "updating" for one whose state
-- is being written), how many reached it on each day of Brasília, so the rule estoque-v1 says their age and which
-- stagnated (the limits of the setting `controladoria` go with it); the first cases of each column, the longest there
-- first (more of the one named in p_more), each with who has it now (the client, the firm, OneJur, the court); the
-- open cases of each of the firm's areas; whether the test cases are
-- counted (TR-055: while the firm has no real case, or when asked); and whether the firm runs on its simulators (the
-- user, 2026-12-16), which read the test court in place of the courts. Of an area, or of all. Null for anybody else.
create or replace function api.gestao_control_board(p_area uuid, p_tests boolean, p_more text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (
    select private.firm() as id, private.gestao_has_real_case(private.firm()) as has_real
  ),
  t as (select f.id, f.has_real, coalesce(p_tests, false) or not f.has_real as counted from firm f),
  k as (
    select c.id, c.number, c.area_id, c.is_test, s.step_since, s.holder,
           case when s.case_id is null then 'updating' when s.holder = 'court' then 'court' else s.step end as col
    from cases.cases c
    left join cases.case_state s on s.case_id = c.id
    cross join t
    where c.org_id = t.id and c.stage not in ('closed', 'refused') and (t.counted or not c.is_test)
  ),
  scoped as (select * from k where p_area is null or k.area_id = p_area),
  ranked as (
    select s.*, row_number() over (partition by s.col order by s.step_since nulls last, s.number) as place
    from scoped s
  )
  select case when (select id from firm) is null or not private.gestao_reads_control() then null else
    jsonb_build_object(
      'tests_counted', (select counted from t),
      'has_real', (select has_real from t),
      'stand_ins', private.firm_stand_ins((select id from t)),
      'test_cases', (select count(*)::int from cases.cases c
                     where c.org_id = (select id from firm) and c.is_test and c.stage not in ('closed', 'refused')
                       and (p_area is null or c.area_id = p_area)),
      'limits', (select s.value -> 'stagnant_days' from ref.settings s where s.key = 'controladoria'),
      'ages', coalesce((
        select jsonb_agg(jsonb_build_object('col', g.col, 'since_on', g.since_on::text, 'n', g.n)
                         order by g.col, g.since_on)
        from (select s.col, (s.step_since at time zone 'America/Sao_Paulo')::date as since_on, count(*)::int as n
              from scoped s group by 1, 2) g), '[]'::jsonb),
      'cards', coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', r.id, 'number', r.number, 'col', r.col, 'since', r.step_since, 'is_test', r.is_test,
            'holder', r.holder,
            'people', (select string_agg(p.full_name, ', ' order by x.position, x.added_at)
                       from cases.parties x join core.people p on p.id = x.person_id
                       where x.case_id = r.id and x.role = 'author'))
          order by r.col, r.place)
        from ranked r
        where r.place <= case when r.col = p_more then 60 else 5 end), '[]'::jsonb),
      'areas', coalesce((
        select jsonb_agg(jsonb_build_object('area_id', a.id, 'name', a.name, 'n', a.n) order by a.n desc, a.name)
        from (select fa.id, fa.name, count(k.id)::int as n
              from core.firm_areas fa
              join k on k.area_id = fa.id
              where fa.org_id = (select id from firm)
              group by fa.id, fa.name) a), '[]'::jsonb)
    ) end
$$;
