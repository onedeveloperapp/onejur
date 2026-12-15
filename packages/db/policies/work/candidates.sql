-- A candidate is named only to who sees their vacancy (parity TR-070; Lei 9.029/1995; LGPD): who manages the selection
-- (the talent bank included), or who interviews for the candidate's vacancy. A restrictive policy beside the generated
-- firm and second-factor ones.
drop policy if exists hiring_sees on work.candidates;
create policy hiring_sees on work.candidates as restrictive to authenticated
  using ((select private.manages_hiring()) or (vacancy_id is not null and private.sees_vacancy(vacancy_id)));
