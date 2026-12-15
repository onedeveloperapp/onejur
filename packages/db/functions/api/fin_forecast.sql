-- The next 13 weeks of the firm's books and the success expected (FI-069), to who reads the books, computed on reading:
-- the balance of today in the firm's own accounts as the books keep it (fin.account_state), never a client's money nor
-- a custody; each week from this one's Monday with what the open bills to receive and to pay still owe in it (a bill
-- past its day counts in this week); and, apart and never in the weeks, the success fees expected from the judgments
-- won and the settlements of the open cases with fees whose money did not come: the condemnation or the settlement as
-- the court wrote it (each claimant's when it says so) times the case's percent (the settlement's, where the case has
-- one), never under its minimum, with how much of it is of lawsuits whose judgment became final. Null with the books
-- closed or below the level that reads them.
create or replace function api.fin_forecast() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  today date := private.brasilia_today();
  monday date := today - (extract(isodow from today)::int - 1);
begin
  if firm is null or not private.aal_ok() or not private.finance_reads()
     or private.finance_opened_on(firm) is null then
    return null;
  end if;
  return jsonb_build_object(
    'today', today,
    'balance', coalesce((
      select sum(coalesce(s.balance_cents - s.client_money_cents, a.opening_cents))::bigint
      from fin.accounts a left join fin.account_state s on s.account_id = a.id
      where a.org_id = firm and a.archived_at is null and a.kind <> 'custody'), 0),
    'weeks', (
      select jsonb_agg(jsonb_build_object(
        'starts_on', w.starts_on,
        'in_cents', coalesce((select sum(b.cents - b.paid_cents)::bigint from fin.bills b
                              where b.org_id = firm and b.status = 'open' and b.direction = 'receive'
                                and greatest(b.due_on, today) between w.starts_on and w.starts_on + 6), 0),
        'out_cents', coalesce((select sum(b.cents - b.paid_cents)::bigint from fin.bills b
                               where b.org_id = firm and b.status = 'open' and b.direction = 'pay'
                                 and greatest(b.due_on, today) between w.starts_on and w.starts_on + 6), 0))
        order by w.starts_on)
      from (select (monday + 7 * n)::date as starts_on from generate_series(0, 12) as n) w),
    'expected', (
      select jsonb_build_object(
        'cents', coalesce(sum(x.fee), 0)::bigint,
        'final_cents', coalesce(sum(x.fee) filter (where x.final), 0)::bigint,
        'lawsuits', count(*)::int,
        'cases', count(distinct x.case_id)::int)
      from (
        select l.case_id,
               greatest(round(won.value * (case when won.kind = 'acordo' and cf.settlement_percent is not null
                                                then cf.settlement_percent else cf.success_percent end) / 100)::bigint,
                        cf.success_min_cents) as fee,
               exists (select 1 from lawsuits.facts t where t.lawsuit_id = l.id and t.kind = 'transito'
                         and t.status <> 'corrected') as final
        from lawsuits.lawsuits l
        join cases.cases c on c.id = l.case_id and c.stage not in ('closed', 'refused') and not c.is_test
        join fin.case_finance cf on cf.case_id = l.case_id and cf.success_percent > 0
        cross join lateral (
          select f.kind, f.cents * (case when f.per_claimant
                                         then greatest((select count(*) from lawsuits.claimants k
                                                        where k.lawsuit_id = l.id), 1)
                                         else 1 end) as value
          from lawsuits.facts f
          where f.lawsuit_id = l.id and f.status <> 'corrected' and f.cents is not null
            and (f.kind = 'acordo' or (f.kind in ('sentenca', 'acordao') and f.result in ('procedente', 'parcial')))
          order by (f.kind = 'acordo') desc, f.created_at desc, f.id
          limit 1
        ) won
        where l.org_id = firm
          and not exists (select 1 from lawsuits.facts r where r.lawsuit_id = l.id and r.kind = 'alvara'
                            and r.received_on is not null and r.status <> 'corrected')
      ) x));
end
$$;
