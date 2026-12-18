-- The Funil of an area for a person of the firm (parity MK-001, MK-006, MK-008, MK-010): the firm's own areas with a
-- board, by name, and how many of its areas have none; the area read (the one asked for, else the first, never an
-- empty page) with its stages; each column's count and its newest cards (the open ones today, those that ended in the
-- month, Brasília's); the numbers of the top (in negotiation with how many open cards have a value, the month's leads,
-- those OneJur attended alone, the month's meetings with the area's people, held and set, D37 and MK-081, the cases and
-- the losses of the month); the month's origins; how many people the attendant referred to a colleague in the month,
-- of areas the firm does not serve, the whole firm's since such an area has no board (D37, MK-080); the platform's
-- reasons and the firm's own; how OneJur moves the cards (the firm's decision move_funnel_card); and what the person may
-- do. Never a fee share. Null for whoever is not of the firm.
create or replace function api.funnel_board(p_area uuid default null, p_month date default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_reader();
  a core.firm_areas;
  v_month date := date_trunc('month', coalesce(p_month, private.brasilia_today()))::date;
  v_from timestamptz;
  v_to timestamptz;
  v_most int;
begin
  if firm is null then
    return null;
  end if;
  v_from := private.brasilia_start(v_month);
  v_to := private.brasilia_start((v_month + interval '1 month')::date);
  v_most := least(greatest(coalesce(((select private.knobs()) #>> '{funnel,column_most}')::int, 50), 3), 200);
  a := private.funnel_area_of(firm, p_area);
  return jsonb_build_object(
    'month', v_month,
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by lower(x.name), x.id)
                       from core.firm_areas x
                       where x.org_id = firm and x.removed_at is null
                         and exists (select 1 from mkt.funnel_stages s where s.area_id = x.id and s.removed_at is null)),
                      '[]'::jsonb),
    -- The firm's areas with no board (an area a module brought, whose board comes with the module, F13): with none
    -- in 'areas', the page tells "no area yet" from "no area of the firm's own".
    'unboarded', (select count(*) from core.firm_areas x
                  where x.org_id = firm and x.removed_at is null
                    and not exists (select 1 from mkt.funnel_stages s where s.area_id = x.id and s.removed_at is null)),
    'area', case when a.id is not null then jsonb_build_object('id', a.id, 'name', a.name,
      'script', exists (select 1 from core.area_scripts s where s.area_id = a.id and s.status = 'published'),
      'proposed', exists (select 1 from mkt.funnel_stages s where s.area_id = a.id and s.removed_at is null and s.proposed))
      end,
    'stages', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'key', s.key, 'name', s.name, 'rule', s.rule)
                                         order by s.position, s.created_at)
                        from mkt.funnel_stages s where s.area_id = a.id and s.removed_at is null), '[]'::jsonb),
    'columns', coalesce((select jsonb_object_agg(x.col, x.n) from (
        select coalesce(f.outcome, f.stage_id::text) as col, count(*) as n
        from mkt.funnel_cards f
        where f.org_id = firm and f.area_id = a.id
          and (f.outcome is null or (f.closed_at >= v_from and f.closed_at < v_to))
        group by 1) x), '{}'::jsonb),
    'cards', coalesce((select jsonb_agg(private.funnel_card_view(f) order by f.stage_at desc, f.id)
                       from mkt.funnel_cards f
                       join (select z.id, row_number() over (partition by coalesce(z.outcome, z.stage_id::text)
                                                             order by coalesce(z.closed_at, z.stage_at) desc, z.id) as n
                             from mkt.funnel_cards z
                             where z.org_id = firm and z.area_id = a.id
                               and (z.outcome is null or (z.closed_at >= v_from and z.closed_at < v_to))) r
                         on r.id = f.id and r.n <= v_most), '[]'::jsonb),
    'numbers', (select jsonb_build_object(
        'open', count(*) filter (where f.outcome is null),
        'open_with_value', count(*) filter (where f.outcome is null and f.value_cents is not null),
        'open_value_cents', coalesce(sum(f.value_cents) filter (where f.outcome is null), 0),
        'leads', (select count(*) from private.funnel_leads(firm, v_from, v_to) l where l.area_id = a.id),
        'alone', count(*) filter (where f.created_at >= v_from and f.created_at < v_to and f.conversation_id is not null
                                    and f.person_wrote_at is null),
        'meetings', (select jsonb_build_object('done', count(*) filter (where m.status = 'done'),
                                               'scheduled', count(*) filter (where m.status = 'scheduled'))
                     from work.client_meetings m
                     where m.org_id = firm and m.status in ('scheduled', 'done')
                       and m.starts_at >= v_from and m.starts_at < v_to
                       and private.funnel_meeting_area(firm, m.conversation_id, a.id)),
        'won', count(*) filter (where f.outcome = 'won' and f.closed_at >= v_from and f.closed_at < v_to),
        'lost', count(*) filter (where f.outcome = 'lost' and f.closed_at >= v_from and f.closed_at < v_to))
      from mkt.funnel_cards f where f.org_id = firm and f.area_id = a.id),
    'origins', coalesce((select jsonb_agg(jsonb_build_object('origin', o.origin, 'leads', o.leads,
                                                             'qualified', o.qualified, 'cases', o.cases)
                                          order by o.leads desc, o.origin)
                         from (select f.origin, count(*) as leads, count(*) filter (where f.qualified_at is not null) as qualified,
                                      count(*) filter (where f.outcome = 'won') as cases
                               from private.funnel_leads(firm, v_from, v_to) f
                               where f.area_id = a.id
                               group by f.origin) o), '[]'::jsonb),
    'referred', (select count(distinct r.conversation_id) from msg.referrals r
                 where r.org_id = firm and r.created_at >= v_from and r.created_at < v_to),
    'reasons', coalesce((select private.knobs()) #> '{funnel,loss_reasons}', '[]'::jsonb),
    'firm_reasons', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name) order by r.position, r.created_at)
                              from mkt.funnel_loss_reasons r where r.org_id = firm and r.removed_at is null), '[]'::jsonb),
    'mode', (private.autonomy_mode(firm, 'move_funnel_card')).mode,
    'may', jsonb_build_object('stages', private.decides() and current_setting('app.visit', true) is distinct from 'on',
                              'move', current_setting('app.visit', true) is distinct from 'on'));
end
$$;
