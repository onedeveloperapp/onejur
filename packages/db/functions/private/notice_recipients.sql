-- Who of a case is told by the process notices (parity AT-058): every adult author, and, for an author with a guardian
-- in the case, the guardian instead; a minor with no guardian in the case is told nothing. for_party is the party the
-- notice speaks for (a guardian speaks for the minor and for themself); seat orders a family, so one phone is told
-- once and always by the same person.
create or replace function private.notice_recipients(p_case uuid)
returns table (for_party uuid, person_id uuid, first_name text, wa_id text, uf text, seat int)
language sql stable security definer set search_path = ''
as $$
  select a.id, p.id, split_part(btrim(p.full_name), ' ', 1), private.wa_of(p.phone), p.uf, a.position
  from cases.parties a
  join core.people p on p.id = a.person_id
  where a.case_id = p_case and a.role = 'author'
    and not exists (select 1 from cases.parties g where g.guardian_of = a.id)
    and (p.birth_date is null or p.birth_date <= (current_date - interval '18 years')::date)
  union all
  select s.for_party, p.id, split_part(btrim(p.full_name), ' ', 1), private.wa_of(p.phone), p.uf, g.position
  from cases.parties g
  join core.people p on p.id = g.person_id
  cross join lateral (values (g.guardian_of), (g.id)) s (for_party)
  where g.case_id = p_case and g.role = 'guardian'
$$;
