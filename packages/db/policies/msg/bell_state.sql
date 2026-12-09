drop policy if exists own_state on msg.bell_state;
create policy own_state on msg.bell_state for select to authenticated using (user_id = (select auth.uid()));
