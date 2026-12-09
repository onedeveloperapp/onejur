drop policy if exists readable on ref.attention_kinds;
create policy readable on ref.attention_kinds for select to authenticated, operator, app_server, app_worker using (true);
