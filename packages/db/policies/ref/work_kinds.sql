drop policy if exists readable on ref.work_kinds;
create policy readable on ref.work_kinds for select to authenticated, operator, app_server, app_worker using (true);
