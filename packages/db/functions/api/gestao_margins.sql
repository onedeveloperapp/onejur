-- The money of each case (parity TR-052, FI-086), for who reads the books (private.finance_reads()) at aal2: the fees
-- received (what was paid of its bills of fees, success and acts), its direct costs (what the firm paid and nobody
-- gives back: a cost owed by nobody, one the firm took on, or one whose bill to the client was cancelled or written
-- off, less what was paid of it) and the margin; the firm's general costs are not here, and the page says so. The
-- test cases count as the numbers do (TR-055). Null for anybody else.
create or replace function api.gestao_margins(p_tests boolean) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (
    select private.firm() as id,
           coalesce(p_tests, false) or not private.gestao_has_real_case(private.firm()) as tests
  ),
  money as (
    select c.id as case_id, c.number,
      coalesce((select sum(b.paid_cents) from fin.bills b
                where b.case_id = c.id and b.direction = 'receive' and b.source in ('fees', 'success', 'act')), 0) as fees,
      coalesce((select sum(cc.cents) from fin.case_costs cc
                where cc.case_id = c.id and cc.paid_by = 'firm' and (cc.owed_by is null or cc.absorbed_at is not null)), 0)
        + coalesce((select sum(greatest(cc.cents - coalesce(b.paid_cents, 0), 0)) from fin.case_costs cc
                    join fin.bills b on b.id = cc.bill_id
                    where cc.case_id = c.id and cc.paid_by = 'firm' and cc.owed_by is not null
                      and cc.absorbed_at is null and b.status in ('cancelled', 'written_off')), 0) as costs
    from cases.cases c
    cross join firm f
    where c.org_id = f.id and (f.tests or not c.is_test)
      and (exists (select 1 from fin.bills b where b.case_id = c.id and b.direction = 'receive'
                     and b.source in ('fees', 'success', 'act'))
           or exists (select 1 from fin.case_costs cc where cc.case_id = c.id and cc.paid_by = 'firm'))
  )
  select case when (select id from firm) is null or not private.aal_ok() or not private.finance_reads() then null
    else coalesce((select jsonb_agg(jsonb_build_object('case_id', m.case_id, 'case_number', m.number,
                                                       'fees_cents', m.fees, 'costs_cents', m.costs,
                                                       'margin_cents', m.fees - m.costs)
                                    order by m.fees - m.costs desc, m.number)
                   from money m), '[]'::jsonb) end
$$;
