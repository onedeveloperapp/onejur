-- A test conversation of the attendant's test phone is read by the person who wrote it only (AT-038), beside the
-- firm's isolation and the second factor the catalog gives every table; written through their own command and the
-- worker.
drop policy if exists own_tests on msg.attendant_tests;
create policy own_tests on msg.attendant_tests as restrictive for select to authenticated
  using (user_id = (select auth.uid()));
