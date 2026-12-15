-- fin.success_fee is due for every alvará received, of a case whose fees take a share of it (the settlement's percent
-- for a settled lawsuit, else the success percent, as exito-v1 reads them), of a firm whose books are open, with no
-- bill of its success nor job (E: the hourly net).
create or replace function worker.reconcile_fin_success() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.success_fee', f.id::text, f.org_id, '{}'::jsonb))::int
  from lawsuits.facts f
  join fin.case_finance cf on cf.case_id = f.case_id
  where f.kind = 'alvara' and f.status <> 'corrected' and f.received_on is not null and f.received_cents > 0
    and case when cf.settlement_percent is not null
                  and exists (select 1 from lawsuits.facts a where a.lawsuit_id = f.lawsuit_id and a.kind = 'acordo'
                              and a.status <> 'corrected')
             then cf.settlement_percent else cf.success_percent end > 0
    and private.finance_opened_on(f.org_id) is not null
    and not exists (select 1 from fin.bills b where b.org_id = f.org_id and b.origin_key = 'success:' || f.id::text)
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.success_fee' and j.key = f.id::text)
$$;
