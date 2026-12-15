-- The client's state the books write (FI-082), whenever a bill changes (private.finance_bill_recompute and every command
-- of the bills): core.people.overdue_since written again for the people the bill to receive names or answers for (the
-- guardians and the authors with no guardian of its case). Time alone makes a bill late: the nightly check
-- (fin.reconcile) writes every person again.
create or replace function private.finance_person_overdue(p_bill uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b fin.bills;
  people uuid[];
begin
  select * into b from fin.bills where id = p_bill;
  if not found or b.direction <> 'receive' then
    return;
  end if;
  select array_agg(distinct x) into people
  from (
    select b.person_id as x where b.person_id is not null
    union all
    select p.person_id from cases.parties p where p.case_id = b.case_id and b.case_id is not null
  ) s;
  if people is null then
    return;
  end if;
  perform private.finance_people_overdue(b.org_id, people);
end
$$;
