-- Who sees the candidate sees this (parity TR-070): who manages the selection, or who interviews for the candidate's
-- vacancy. A restrictive policy beside the generated firm and second-factor ones.
drop policy if exists hiring_sees on work.candidate_comments;
create policy hiring_sees on work.candidate_comments as restrictive to authenticated
  using ((select private.manages_hiring()) or private.sees_candidate(candidate_id));
