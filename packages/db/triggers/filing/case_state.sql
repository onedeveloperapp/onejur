-- The case's top follows its filing (private.filing_case_state; caso-5 of the review).
drop trigger if exists submissions_case_state on filing.submissions;
create trigger submissions_case_state
  after insert or update of state, held_at, confirmed_at, batch_id on filing.submissions
  for each row execute function private.filing_case_state();
drop trigger if exists batches_case_state on filing.batches;
create trigger batches_case_state
  after update of status, waiting_for, turn on filing.batches
  for each row execute function private.filing_case_state();
