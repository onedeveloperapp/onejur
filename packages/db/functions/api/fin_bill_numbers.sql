-- The numbers of the bills (FI-029, FI-030, FI-031, FI-034, FI-035), to who reads the books, in one read: the month's
-- four (what is still to receive and to pay of the bills due this month, what is late of both ways and how many, what
-- was received this month), the default of the receivables past their day by how long (1 to 30, 31 to 60, 61 to 90, 91
-- to 180, more than 180 days) and who owes the most (the five largest, by the counterparty), how many receivables are
-- near the five years in which fees may be charged (Estatuto da Advocacia, art. 25: within the setting's months of
-- them), whether the firm's reminders are on and whether the firm said how its client pays it, OneJur's series with
-- their next bill, and the latest batches of old bills brought. Null below the level that reads the books.
create or replace function api.fin_bill_numbers() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  today date := private.brasilia_today();
  month_start date := date_trunc('month', today)::date;
  next_month date := (date_trunc('month', today) + interval '1 month')::date;
  old_years int := coalesce(((select private.knobs()) -> 'finance_bills' ->> 'old_years')::int, 5);
  old_months int := coalesce(((select private.knobs()) -> 'finance_bills' ->> 'old_warn_months')::int, 6);
  s fin.firm_settings;
begin
  if firm is null or not private.aal_ok() or not private.finance_reads() then
    return null;
  end if;
  select * into s from fin.firm_settings x where x.org_id = firm;
  return jsonb_build_object(
    'today', today,
    'opened', s.opened_on is not null,
    'reminders_on', coalesce(s.reminders_on, false),
    'way_to_pay', s.pix_key is not null or s.pay_link is not null,
    'month', (
      select jsonb_build_object(
        'receive', coalesce(sum(b.cents - b.paid_cents) filter (
          where b.status = 'open' and b.direction = 'receive' and b.due_on >= month_start and b.due_on < next_month), 0),
        'pay', coalesce(sum(b.cents - b.paid_cents) filter (
          where b.status = 'open' and b.direction = 'pay' and b.due_on >= month_start and b.due_on < next_month), 0),
        'late', coalesce(sum(b.cents - b.paid_cents) filter (where b.status = 'open' and b.due_on < today), 0),
        'late_count', count(*) filter (where b.status = 'open' and b.due_on < today and b.cents > b.paid_cents),
        'received', coalesce((
          select sum(p.base_cents + p.extra_cents) from fin.bill_payments p
          join fin.bills x on x.id = p.bill_id
          where p.org_id = firm and p.undone_at is null and x.direction = 'receive'
            and p.paid_on >= month_start and p.paid_on < next_month), 0))
      from fin.bills b where b.org_id = firm),
    'aging', (
      with late as (
        select b.cents - b.paid_cents as rest, today - b.due_on as days,
               coalesce(nullif(btrim(b.counterparty), ''), nullif(btrim(b.description), ''), '') as who
        from fin.bills b
        where b.org_id = firm and b.status = 'open' and b.direction = 'receive' and b.due_on < today
          and b.cents > b.paid_cents
      ),
      bands as (
        select band, position from (values ('1-30', 1), ('31-60', 2), ('61-90', 3), ('91-180', 4), ('180+', 5))
          v (band, position)
      )
      select jsonb_build_object(
        'count', (select count(*) from late),
        'cents', coalesce((select sum(rest) from late), 0),
        'bands', (select jsonb_agg(jsonb_build_object('band', d.band,
                    'count', (select count(*) from late l where case
                      when l.days <= 30 then '1-30' when l.days <= 60 then '31-60' when l.days <= 90 then '61-90'
                      when l.days <= 180 then '91-180' else '180+' end = d.band),
                    'cents', coalesce((select sum(l.rest) from late l where case
                      when l.days <= 30 then '1-30' when l.days <= 60 then '31-60' when l.days <= 90 then '61-90'
                      when l.days <= 180 then '91-180' else '180+' end = d.band), 0)) order by d.position)
                  from bands d),
        'clients', coalesce((
          select jsonb_agg(jsonb_build_object('name', t.name, 'count', t.n, 'cents', t.cents)
                           order by t.cents desc, t.name)
          from (select min(l.who) as name, count(*) as n, sum(l.rest) as cents
                from late l where l.who <> '' group by lower(l.who)
                order by sum(l.rest) desc, min(l.who) limit 5) t), '[]'::jsonb))),
    'old_count', (
      select count(*) from fin.bills b
      where b.org_id = firm and b.status = 'open' and b.direction = 'receive' and b.cents > b.paid_cents
        and b.due_on < (today - make_interval(years => old_years) + make_interval(months => old_months))::date),
    'series', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'direction', x.direction, 'counterparty', x.counterparty,
               'category', (select c.name from fin.categories c where c.id = x.category_id), 'cents', x.cents,
               'day', x.day, 'status', x.status, 'stopped_reason', x.stopped_reason,
               'next_due_on', (select min(b.due_on) from fin.bills b where b.series_id = x.id and b.status = 'open'))
             order by x.status, x.counterparty)
      from fin.series x where x.org_id = firm), '[]'::jsonb),
    'imports', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', y.id, 'file_name', y.file_name, 'state', y.state, 'at', y.created_at,
               'created', (select count(*) from ops.import_rows r where r.batch_id = y.id and r.outcome = 'created'),
               'exists', (select count(*) from ops.import_rows r where r.batch_id = y.id and r.outcome = 'exists'),
               'refused', (select count(*) from ops.import_rows r where r.batch_id = y.id and r.outcome = 'refused'),
               'reverted', (select count(*) from ops.import_rows r where r.batch_id = y.id and r.outcome = 'reverted'),
               'kept', (select count(*) from ops.import_rows r where r.batch_id = y.id and r.outcome = 'kept'))
             order by y.created_at desc)
      from (select * from ops.import_batches z where z.org_id = firm and z.kind = 'bills'
            order by z.created_at desc limit 5) y), '[]'::jsonb));
end
$$;
