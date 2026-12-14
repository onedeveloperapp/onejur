-- What updating a judgment reads (parity TB-067): a lawsuit whose judgment became final (a fact kept), with the value
-- it condemned (the latest decision or settlement kept with a value), the days the correction and the interest run
-- from, the day it became final, what was deposited, and the monthly rates kept. Null otherwise.
create or replace function worker.amount_target(p_lawsuit uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', l.org_id, 'case_id', l.case_id, 'principal', d.cents,
    'correction_from', private.lawsuit_fact_day(d.id), 'interest_from', coalesce(l.filed_on, private.lawsuit_fact_day(d.id)),
    'final_on', private.lawsuit_fact_day(t.id),
    'deposited', coalesce((select sum(x.cents) from lawsuits.facts x where x.lawsuit_id = l.id and x.kind = 'deposito'
                           and x.status <> 'corrected' and x.cents is not null), 0),
    'rates', jsonb_build_object(
      'ipca', coalesce((select jsonb_object_agg(r.month, r.rate) from ref.index_rates r where r.series = 'ipca'), '{}'),
      'selic', coalesce((select jsonb_object_agg(r.month, r.rate) from ref.index_rates r where r.series = 'selic'), '{}')))
  from lawsuits.lawsuits l
  join lateral (select x.* from lawsuits.facts x where x.lawsuit_id = l.id and x.kind in ('sentenca', 'acordao', 'acordo')
                and x.status = 'kept' and x.cents is not null order by x.created_at desc limit 1) d on true
  join lateral (select x.* from lawsuits.facts x where x.lawsuit_id = l.id and x.kind = 'transito' and x.status = 'kept'
                order by x.created_at desc limit 1) t on true
  where l.id = p_lawsuit
$$;
