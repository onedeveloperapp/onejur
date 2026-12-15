-- Who a case's money is of, when a bill names nobody (FI-033, FI-043): the first adult claimant of the case, else who
-- answers for a minor claimant, else anybody of the case. Their person and name: the receipt's payer, the counterparty
-- of the bills OneJur writes of the case's fees.
create or replace function private.finance_case_client(p_case uuid, out person_id uuid, out name text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name
  from cases.parties x
  join core.people p on p.id = x.person_id
  where x.case_id = p_case
  order by (x.role = 'author' and not exists (select 1 from cases.parties g where g.guardian_of = x.id)) desc,
           (x.role = 'guardian') desc, x.position, x.added_at
  limit 1
$$;
