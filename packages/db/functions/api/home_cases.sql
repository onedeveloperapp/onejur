-- The Hoje's cases (parity TR-008, TR-009): whether the firm has any case yet (the empty Hoje says OneJur waits for
-- the first) and whether it has an area a case can be of (with none, the areas come first); the open cases by where
-- each is, read as the control's board reads them (the step its rule stored, the court for a case the court has,
-- "updating" while its state is written), in the order of the way, so the home, the board and the case's own top say
-- one step and each line opens /casos with the cut that counts it; the five most recent open cases with their client,
-- area, kind and where each is; whether the person may bring the firm's portfolio (the import's own rule), and whether
-- the home offers it (the firm said in its setup that it used another system, and brought none yet); the firm's own
-- modules with their area, each leading to its cases (no module, no line: the owner, 2026-12-05); and whether the
-- firm's WhatsApp is linked, read as the setup's Canais step reads it (a simulated number counts only while the
-- operator keeps the stand-ins on), so the empty Hoje never says the first case comes by a WhatsApp nobody linked. For
-- everyone of the firm. Null outside a firm.
create or replace function api.home_cases() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.firm() as id),
  open_cases as (
    select c.id, c.number, c.opened_at, c.area_id, c.case_type, c.is_test,
           case when s.case_id is null then 'updating' when s.holder = 'court' then 'court' else s.step end as col
    from cases.cases c
    left join cases.case_state s on s.case_id = c.id
    where c.org_id = (select id from firm) and c.stage not in ('closed', 'refused')
  ),
  places (col, place) as (
    values ('intake', 1), ('documents', 2), ('signature', 3), ('drafting', 4), ('filing', 5), ('court', 6),
           ('hearing', 7), ('judgment', 8), ('payment', 9), ('updating', 10)
  ),
  can_import as (
    select coalesce(private.firm_function() in ('socio', 'advogado', 'controladoria'), false)
           and current_setting('app.visit', true) is distinct from 'on' as yes
  ),
  brought as (
    select exists (select 1 from ops.import_batches b where b.org_id = (select id from firm)
                   and b.kind = 'portfolio') as yes
  )
  select case when (select id from firm) is null then null else jsonb_build_object(
    'any', exists (select 1 from cases.cases c where c.org_id = (select id from firm)),
    'has_area', exists (
      select 1 from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
      where a.org_id = (select id from firm) and a.removed_at is null
        and (l.module_key is null
             or exists (select 1 from core.firm_modules m where m.org_id = a.org_id and m.module_key = l.module_key))),
    'stock', coalesce((select jsonb_agg(jsonb_build_object('col', x.col, 'count', x.n)
                                        order by coalesce(p.place, 99), x.col)
                       from (select o.col, count(*)::int as n from open_cases o group by o.col) x
                       left join places p on p.col = x.col), '[]'::jsonb),
    'latest', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', o.id, 'number', o.number, 'col', o.col, 'opened_at', o.opened_at,
                          'area', (select a.name from core.firm_areas a where a.id = o.area_id),
                          'case_type', o.case_type, 'is_test', o.is_test,
                          'client', (select pe.full_name from cases.parties x join core.people pe on pe.id = x.person_id
                                     where x.case_id = o.id order by x.position limit 1))
                        order by o.opened_at desc, o.number desc)
                        from (select * from open_cases order by opened_at desc, number desc limit 5) o), '[]'::jsonb),
    'modules', coalesce((select jsonb_agg(jsonb_build_object(
                           'key', r.key, 'name', r.name,
                           'area_id', (select a.id from core.firm_areas a join ref.law_areas l on l.key = a.law_area
                                       where a.org_id = m.org_id and a.removed_at is null and l.module_key = r.key
                                       order by a.created_at limit 1))
                         order by r.position, r.key)
                         from core.firm_modules m join ref.modules r on r.key = m.module_key
                         where m.org_id = (select id from firm)), '[]'::jsonb),
    'portfolio_brought', (select yes from brought),
    'can_import', (select yes from can_import),
    'portfolio_offer', (select yes from can_import) and not (select yes from brought)
      and exists (select 1 from core.firm_operation o where o.org_id = (select id from firm)
                  and o.previous_system is not null and o.previous_system <> 'nenhum'),
    'whatsapp', exists (select 1 from msg.numbers n where n.org_id = (select id from firm) and n.state = 'active'
                        and (n.provider <> 'simulator' or private.firm_stand_ins((select id from firm))))
  ) end
$$;
