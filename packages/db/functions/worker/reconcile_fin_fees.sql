-- fin.fees_on_contract is due for every case whose fees are set and not written as bills while its firm's books are
-- open, and for every case with no fees whose client signed the fee contract and that has terms in force, with no job
-- (E: the hourly net; it also writes the bills of the cases whose fees were set before the books opened).
create or replace function worker.reconcile_fin_fees() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.fees_on_contract', c.id::text, c.org_id, '{}'::jsonb))::int
  from cases.cases c
  left join fin.case_finance cf on cf.case_id = c.id
  where ((cf.fees_set_at is not null and cf.bills_at is null and private.finance_opened_on(c.org_id) is not null)
         or (cf.fees_set_at is null
             and exists (select 1 from docs.case_papers p
                         join docs.signature_envelopes e on e.paper_id = p.id and e.state = 'signed'
                         where p.case_id = c.id and p.kind = 'fee_contract')
             and (private.finance_terms_for(c.id)).id is not null))
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.fees_on_contract' and j.key = c.id::text)
$$;
