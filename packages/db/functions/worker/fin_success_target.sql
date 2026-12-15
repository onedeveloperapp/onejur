-- What the worker decides an alvará's success fee from (FI-046): the alvará received (its value and day), whether the
-- lawsuit was settled, the case's success percent, minimum and settlement percent, the books' first day, and whether
-- its bill exists. Null for a fact that is gone, no alvará, corrected or not received.
create or replace function worker.fin_success_target(p_fact uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', f.org_id,
    'case_id', f.case_id,
    'received_cents', f.received_cents,
    'received_on', f.received_on,
    'settlement', exists (select 1 from lawsuits.facts a where a.lawsuit_id = f.lawsuit_id and a.kind = 'acordo'
                          and a.status <> 'corrected'),
    'success_percent', coalesce(cf.success_percent, 0),
    'success_min_cents', coalesce(cf.success_min_cents, 0),
    'settlement_percent', cf.settlement_percent,
    'opened_on', private.finance_opened_on(f.org_id),
    'billed', exists (select 1 from fin.bills b where b.org_id = f.org_id and b.origin_key = 'success:' || f.id::text))
  from lawsuits.facts f
  left join fin.case_finance cf on cf.case_id = f.case_id
  where f.id = p_fact and f.kind = 'alvara' and f.status <> 'corrected' and f.received_on is not null
$$;
