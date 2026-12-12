-- A suggested answer is read by the person who asked for it only (AT-037), beside the firm's isolation and the second
-- factor the catalog gives every table; written through their own command and the worker.
drop policy if exists own_suggestions on msg.suggestions;
create policy own_suggestions on msg.suggestions as restrictive for select to authenticated
  using (user_id = (select auth.uid()));
