-- A person reads only their own bell, on top of the firm's generated policies.
drop policy if exists own_bell on msg.notifications;
create policy own_bell on msg.notifications as restrictive for select to authenticated
  using (user_id = (select auth.uid()));
