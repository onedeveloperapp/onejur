-- Who sees a vacancy sees this (parity TR-067; Lei 9.029/1995; LGPD): who manages the selection, or who interviews for
-- that vacancy and no other. A restrictive policy beside the generated firm and second-factor ones; the helper is a
-- definer, so the policies of the hiring's tables never read each other.
drop policy if exists hiring_sees on work.vacancy_interviewers;
create policy hiring_sees on work.vacancy_interviewers as restrictive to authenticated
  using ((select private.manages_hiring()) or private.sees_vacancy(vacancy_id));
