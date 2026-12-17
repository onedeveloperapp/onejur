-- The Hoje's cases (parity TR-008, TR-009): whether the firm has any case yet (the empty Hoje says OneJur waits for
-- the first), the stock by stage of the open ones, the five most recent with their client, and whether the firm already
-- brought its portfolio from the system it used before; the firm's own modules, each leading to its cases (no
-- module, no line: the owner, 2026-12-05); and whether the firm's WhatsApp is linked, read as the setup's Canais step
-- reads it (a simulated number counts only while the operator keeps the stand-ins on), so the empty Hoje never says
-- the first case comes by a WhatsApp nobody linked. For everyone of the firm. Null outside a firm.
create or replace function api.home_cases() returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.firm() as id)
  select case when (select id from firm) is null then null else jsonb_build_object(
    'any', exists (select 1 from cases.cases c where c.org_id = (select id from firm)),
    'stock', coalesce((select jsonb_object_agg(x.stage, x.n) from (
                         select c.stage, count(*)::int as n from cases.cases c
                         where c.org_id = (select id from firm) and c.stage not in ('closed', 'refused')
                         group by c.stage) x), '{}'::jsonb),
    'latest', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'number', c.number, 'stage', c.stage,
                                                            'opened_at', c.opened_at, 'client', c.client)
                                         order by c.opened_at desc)
                        from (select k.id, k.number, k.stage, k.opened_at,
                                     (select pe.full_name from cases.parties x join core.people pe on pe.id = x.person_id
                                      where x.case_id = k.id order by x.position limit 1) as client
                              from cases.cases k where k.org_id = (select id from firm)
                              order by k.opened_at desc limit 5) c), '[]'::jsonb),
    'modules', coalesce((select jsonb_agg(jsonb_build_object('key', r.key, 'name', r.name) order by r.position, r.key)
                         from core.firm_modules m join ref.modules r on r.key = m.module_key
                         where m.org_id = (select id from firm)), '[]'::jsonb),
    'portfolio_brought', exists (select 1 from ops.import_batches b where b.org_id = (select id from firm)
                                 and b.kind = 'portfolio'),
    'whatsapp', exists (select 1 from msg.numbers n where n.org_id = (select id from firm) and n.state = 'active'
                        and (n.provider <> 'simulator' or private.firm_stand_ins((select id from firm))))
  ) end
$$;
