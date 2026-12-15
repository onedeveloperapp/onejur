-- Whether who reads may open a résumé (purpose hiring; parity TR-070): who manages the selection, or who interviews for
-- the vacancy of the candidate it is of. The restrictive policy of docs.files asks it only for a résumé, so the short
-- signed address of a file (/api/arquivos) is given to nobody else.
create or replace function private.hiring_file_ok(p_file uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.manages_hiring()
    or exists (
      select 1
      from work.candidates c
      join work.vacancy_interviewers i on i.vacancy_id = c.vacancy_id and i.user_id = auth.uid()
      where c.resume_file_id = p_file
    )
$$;
