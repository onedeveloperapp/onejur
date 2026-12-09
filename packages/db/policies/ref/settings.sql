-- The configuration is read by every role that runs the platform's code; written by migrations and the operator.
drop policy if exists readable on ref.settings;
create policy readable on ref.settings for select to authenticated, operator, app_server, app_worker
  using (true);
