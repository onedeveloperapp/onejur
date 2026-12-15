-- The client's state the books write (FI-082): core.people.overdue_since, the day the oldest bill to receive a person
-- answers for fell due unpaid, or null. A person answers for a bill that names them, and for the bills of a case where
-- they are a guardian or an author with no guardian (a minor's are the guardian's). Open, past its day of Brasília and
-- less paid than owed; a success fee OneJur wrote from an alvará received is never a client's debt (that money came to
-- the firm's hands), and the value is never kept. For some people of a firm (a bill changed), or every person of a firm
-- or of every firm (the nightly check, fin.reconcile). Answers how many people changed.
create or replace function private.finance_people_overdue(p_org uuid, p_people uuid[]) returns int
language sql volatile security definer set search_path = ''
as $$
  with due as materialized (
    select b.org_id, b.person_id, b.case_id, b.due_on
    from fin.bills b
    where (p_org is null or b.org_id = p_org) and b.direction = 'receive' and b.status = 'open'
      and b.source <> 'success' and b.paid_cents < b.cents and b.due_on < private.brasilia_today()
  ),
  holders as (
    select x.case_id, x.person_id
    from cases.parties x
    where x.case_id in (select d.case_id from due d where d.case_id is not null)
      and (x.role = 'guardian'
           or not exists (select 1 from cases.parties g where g.guardian_of = x.id and g.role = 'guardian'))
  ),
  owed as materialized (
    select x.person_id, min(x.due_on) as since
    from (
      select d.person_id, d.due_on from due d where d.person_id is not null
      union all
      select h.person_id, d.due_on from due d join holders h on h.case_id = d.case_id
    ) x
    group by x.person_id
  ),
  target as (
    select p.id, o.since
    from core.people p
    left join owed o on o.person_id = p.id
    where (p_org is null or p.org_id = p_org) and (p_people is null or p.id = any (p_people))
  ),
  changed as (
    update core.people p set overdue_since = t.since
    from target t
    where p.id = t.id and p.overdue_since is distinct from t.since
    returning 1
  )
  select count(*)::int from changed
$$;
