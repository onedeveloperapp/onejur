-- Whether a part of a person's money still waits (FI-066): owed to them, held for a sócio to decide, or a minor's
-- waiting for the judge (theirs, or of a minor they answer for). Erasing the person is refused while one does.
create or replace function private.finance_person_money_waits(p_person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from fin.shares s
    where s.status in ('owed', 'held', 'minor')
      and (s.person_id = p_person
           or exists (select 1 from cases.parties g where g.guardian_of = s.party_id and g.person_id = p_person)))
$$;
