-- Whether who reads sees a candidate (parity TR-070): who manages the selection, or who interviews for the candidate's
-- vacancy. A definer, called by the policies of a candidate's marks and comments.
create or replace function private.sees_candidate(p_candidate uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.manages_hiring()
    or exists (
      select 1
      from work.candidates c
      join work.vacancy_interviewers i on i.vacancy_id = c.vacancy_id and i.user_id = auth.uid()
      where c.id = p_candidate
    )
$$;
