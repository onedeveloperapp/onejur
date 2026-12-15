-- Whom a bill to receive reminds (FI-036): the person a person of the books chose for it, else the client of its case
-- (private.finance_case_client: the first adult claimant, else who answers for a minor). chosen says which. Null when
-- the bill has neither: its steps to the client wait for one.
create or replace function private.finance_bill_client(p_bill uuid, out person_id uuid, out chosen boolean)
language sql stable security definer set search_path = ''
as $$
  select coalesce(b.person_id, (private.finance_case_client(b.case_id)).person_id), b.person_id is not null
  from fin.bills b
  where b.id = p_bill
$$;
