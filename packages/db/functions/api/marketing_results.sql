-- Resultados por canal (parity MK-036, MK-037; the canvas "Números do Marketing", 2026-12-07): what each channel
-- brought the firm in fees and what each case it closed cost, for who reads the books (private.finance_reads); anybody
-- else of the firm reads {access: none}, and books not open yet {access: closed}. The period is the last whole month,
-- or the last 3 or 12 (p_months), beside the same span before it; every area, or one of the firm's own or of a module
-- it has (p_area).
--   - The channel of a case is the one it stores (the first card of the Funil that became it, else its origin; MK-A13),
--     or "none"; an agency counts as a referral unless the module's area is chosen.
--   - Fees are by cash: what entered in the period in the categories of fees of the chart (contratuais, êxito,
--     sucumbência) on a case of the firm, and what is still to receive of those categories now. A fee with no case
--     counts nowhere; a case brought in (an import, the DJEN) counts here.
--   - A case closed is one opened in the period, never refused nor brought in, nor a test case (counted apart, to be
--     said). The leads are the cards of the Funil opened in the period, those that became a case said apart.
--   - The costs are what left in the category Marketing (a bill counts when paid), whole firm whatever the area, in the
--     channel a person confirmed; a cost still with none waits. Only Anúncio and Procura direta have a cost of their
--     own; Geral is the firm's, never spread over the channels. With an area chosen, a channel shows only for what the
--     area has: a cost alone does not bring it.
--   - items: the costs of the last year that wait for a channel (the first 100, with how many) and those of the period
--     with one, for the panel where a person confirms; may.confirm says whether this person confirms.
-- Null for whoever is not of a firm. Nothing comes of the ad accounts until OneJur reads them (the Meta's app).
create or replace function api.marketing_results(p_months int default 1, p_area uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  level text;
  span int := case when p_months in (1, 3, 12) then p_months else 1 end;
  today date := private.brasilia_today();
  last_month date := (date_trunc('month', today) - interval '1 month')::date;
  first_day date;
  end_day date;
  prev_first date;
  from_at timestamptz;
  to_at timestamptz;
  prev_at timestamptz;
  oldest date := today - 365;
  v_area uuid;
  v_area_name text;
  v_module text;
begin
  if auth.uid() is null or firm is null then
    return null;
  end if;
  level := private.finance_level();
  if level not in ('view', 'operate', 'configure') then
    return jsonb_build_object('access', 'none');
  end if;
  if not exists (select 1 from fin.firm_settings s where s.org_id = firm and s.opened_on is not null) then
    return jsonb_build_object('access', 'closed', 'decides', (select private.decides()));
  end if;
  first_day := (last_month - make_interval(months => span - 1))::date;
  end_day := (last_month + interval '1 month')::date;
  prev_first := (first_day - make_interval(months => span))::date;
  from_at := private.brasilia_start(first_day);
  to_at := private.brasilia_start(end_day);
  prev_at := private.brasilia_start(prev_first);
  if p_area is not null then
    select a.id, a.name, l.module_key into v_area, v_area_name, v_module
    from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
    where a.id = p_area and a.org_id = firm and a.removed_at is null
      and (l.module_key is null
           or exists (select 1 from core.firm_modules m where m.org_id = firm and m.module_key = l.module_key));
  end if;
  return (
    with kases as (
      select c.id, c.opened_at, c.stage, c.origin in ('import', 'djen') as brought,
             case when c.channel = 'agency' and v_module is null then 'referral' else coalesce(c.channel, 'none') end
               as channel
      from cases.cases c
      where c.org_id = firm and not c.is_test and (v_area is null or c.area_id = v_area)
    ),
    fees as (
      select c.id from fin.categories c
      where c.org_id = firm and c.code in ('receita.contratuais', 'receita.exito', 'receita.sucumbencia')
    ),
    received as (
      select k.channel,
             coalesce(sum(e.cents) filter (where e.occurred_on >= first_day), 0) as now_cents,
             coalesce(sum(e.cents) filter (where e.occurred_on < first_day), 0) as before_cents
      from fin.entries e join kases k on k.id = e.case_id
      where e.org_id = firm and e.kind = 'income' and e.cancelled_at is null
        and e.category_id in (select id from fees) and e.occurred_on >= prev_first and e.occurred_on < end_day
      group by k.channel
    ),
    open_fees as (
      select k.channel, sum(greatest(b.cents - b.paid_cents, 0)) as cents
      from fin.bills b join kases k on k.id = b.case_id
      where b.org_id = firm and b.direction = 'receive' and b.status = 'open' and b.category_id in (select id from fees)
      group by k.channel
    ),
    closed as (
      select k.channel,
             count(*) filter (where k.opened_at >= from_at) as now_n,
             count(*) filter (where k.opened_at < from_at) as before_n
      from kases k
      where not k.brought and k.stage <> 'refused' and k.opened_at >= prev_at and k.opened_at < to_at
      group by k.channel
    ),
    leads as (
      select case when f.origin = 'agency' and v_module is null then 'referral' else f.origin end as channel,
             count(*) filter (where f.created_at >= from_at) as now_n,
             count(*) filter (where f.created_at < from_at) as before_n,
             count(*) filter (where f.created_at >= from_at and f.outcome = 'won') as won_n
      from mkt.funnel_cards f
      join core.firm_areas a on a.id = f.area_id
      left join ref.law_areas l on l.key = a.law_area
      where f.org_id = firm and f.created_at >= prev_at and f.created_at < to_at
        and (v_area is null or f.area_id = v_area)
        and (l.module_key is null
             or exists (select 1 from core.firm_modules m where m.org_id = firm and m.module_key = l.module_key))
      group by 1
    ),
    spent as (
      select -e.cents as cents, e.occurred_on >= first_day as now,
             case when via.bill_id is not null then via.channel else own.channel end as channel
      from fin.entries e
      join fin.categories c on c.id = e.category_id and c.code = 'despesa.marketing'
      left join mkt.cost_channels own on own.entry_id = e.id
      left join lateral (
        select p.bill_id, x.channel
        from fin.bill_payments p left join mkt.cost_channels x on x.bill_id = p.bill_id
        where p.entry_id = e.id and p.undone_at is null
        order by p.created_at
        limit 1) via on true
      where e.org_id = firm and e.kind = 'expense' and e.cancelled_at is null
        and e.occurred_on >= prev_first and e.occurred_on < end_day
    ),
    keys (key, position) as (
      values ('ads', 1), ('referral', 2), ('organic', 3), ('site', 4), ('returning_client', 5), ('agency', 6),
             ('other', 7), ('none', 8)
    ),
    lines as (
      select k.key, k.position,
             coalesce(l.now_n, 0) as leads, coalesce(l.won_n, 0) as leads_won, coalesce(c.now_n, 0) as cases,
             coalesce(r.now_cents, 0) as received, coalesce(o.cents, 0) as open,
             case when k.key in ('ads', 'organic')
               then coalesce((select sum(s.cents) from spent s where s.now and s.channel = k.key), 0) end as cost
      from keys k
      left join leads l on l.channel = k.key
      left join closed c on c.channel = k.key
      left join received r on r.channel = k.key
      left join open_fees o on o.channel = k.key
    ),
    items as (
      select m.*, p.display_name as who,
             (m.kind = 'entry' and m.day >= first_day and m.day < end_day)
               or (m.kind = 'bill' and ((m.day >= first_day and m.day < end_day)
                                        or (m.paid_on >= first_day and m.paid_on < end_day))) as of_period
      from private.marketing_costs(firm, oldest) m
      left join core.profiles p on p.id = m.confirmed_by
    )
    select jsonb_build_object(
      'access', 'ready',
      -- The money of the span before is compared only when the books were open all through it: before their first day
      -- nothing was counted, which is no zero.
      'period', jsonb_build_object('first', first_day, 'last', last_month, 'months', span, 'before', prev_first,
                                   'compare_money', (select s.opened_on <= prev_first from fin.firm_settings s
                                                     where s.org_id = firm)),
      'areas', coalesce((
        select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'module', l.module_key is not null)
                         order by l.module_key is not null, lower(a.name), a.id)
        from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
        where a.org_id = firm and a.removed_at is null
          and (l.module_key is null
               or exists (select 1 from core.firm_modules m where m.org_id = firm and m.module_key = l.module_key))),
        '[]'::jsonb),
      'area', case when v_area is not null
        then jsonb_build_object('id', v_area, 'name', v_area_name, 'module', v_module is not null) end,
      'channels', coalesce((
        select jsonb_agg(jsonb_build_object('key', r.key, 'leads', r.leads, 'leads_won', r.leads_won,
                                            'cases', r.cases, 'received', r.received, 'open', r.open,
                                            'cost', r.cost) order by r.position)
        from lines r
        where r.leads + r.cases + r.received + r.open > 0 or (v_area is null and coalesce(r.cost, 0) > 0)),
        '[]'::jsonb),
      'totals', jsonb_build_object(
        'received', (select coalesce(sum(now_cents), 0) from received),
        'received_before', (select coalesce(sum(before_cents), 0) from received),
        'open', (select coalesce(sum(cents), 0) from open_fees),
        'cases', (select coalesce(sum(now_n), 0) from closed),
        'cases_before', (select coalesce(sum(before_n), 0) from closed),
        'leads', (select coalesce(sum(now_n), 0) from leads),
        'leads_before', (select coalesce(sum(before_n), 0) from leads),
        -- The test cases the count leaves out, said once on the page so a firm in test knows why it reads none.
        'test_cases', (select count(*) from cases.cases c
                       where c.org_id = firm and c.is_test and (v_area is null or c.area_id = v_area)
                         and not (c.origin in ('import', 'djen')) and c.stage <> 'refused'
                         and c.opened_at >= from_at and c.opened_at < to_at)),
      'costs', (
        select jsonb_build_object(
          'total', coalesce(sum(s.cents) filter (where s.now), 0),
          'before', coalesce(sum(s.cents) filter (where not s.now), 0),
          'ads', coalesce(sum(s.cents) filter (where s.now and s.channel = 'ads'), 0),
          'organic', coalesce(sum(s.cents) filter (where s.now and s.channel = 'organic'), 0),
          'general', coalesce(sum(s.cents) filter (where s.now and s.channel = 'general'), 0),
          'waiting', coalesce(sum(s.cents) filter (where s.now and s.channel is null), 0))
        from spent s),
      'items', jsonb_build_object(
        'waiting_count', (select count(*) from items i where i.channel is null),
        -- Of those, the ones that wait for a person: OneJur proposed, or could not read them.
        'waiting_person', (select count(*) from items i
                           where i.channel is null and (i.proposed_channel is not null or i.ai_failed)),
        'waiting', coalesce((
          select jsonb_agg(w.item order by w.day desc, w.id)
          from (
            select i.day, i.id,
                   jsonb_build_object('row', i.row_id, 'kind', i.kind, 'id', i.id, 'payee', i.payee,
                                      'description', i.description, 'cents', i.cents, 'day', i.day,
                                      'paid_on', i.paid_on, 'status', i.status, 'proposed', i.proposed_channel,
                                      'proposed_by', i.proposed_by, 'reason', i.proposed_reason,
                                      'failed', i.ai_failed) as item
            from items i
            where i.channel is null
            order by i.day desc, i.id
            limit 100) w), '[]'::jsonb),
        'done', coalesce((
          select jsonb_agg(d.item order by d.day desc, d.id)
          from (
            select i.day, i.id,
                   jsonb_build_object('row', i.row_id, 'kind', i.kind, 'id', i.id, 'payee', i.payee,
                                      'description', i.description, 'cents', i.cents, 'day', i.day,
                                      'paid_on', i.paid_on, 'status', i.status, 'proposed', i.proposed_channel,
                                      'proposed_by', i.proposed_by, 'channel', i.channel, 'who', i.who,
                                      'at', i.confirmed_at) as item
            from items i
            where i.channel is not null and i.of_period
            order by i.day desc, i.id
            limit 100) d), '[]'::jsonb)),
      'may', jsonb_build_object('confirm', level in ('operate', 'configure')
                                          and coalesce(current_setting('app.visit', true), '') <> 'on'))
  );
end
$$;
