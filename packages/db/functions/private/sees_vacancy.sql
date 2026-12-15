-- Whether who reads sees a vacancy and its candidates (parity TR-067, TR-070): who manages the selection, or who
-- interviews for that vacancy (and for no other). The candidate is named only to them (Lei 9.029/1995; LGPD). A
-- definer, called by the policies of the hiring's tables, once per row of a vacancy.
create or replace function private.sees_vacancy(p_vacancy uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.manages_hiring()
    or exists (
      select 1 from work.vacancy_interviewers i
      where i.vacancy_id = p_vacancy and i.user_id = auth.uid() and i.org_id = private.firm()
    )
$$;
