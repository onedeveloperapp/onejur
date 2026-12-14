-- lawsuits.djen_history is due for every lawsuit whose history was asked and not read, with no job (E: the hourly net).
create or replace function worker.reconcile_djen_history() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.djen_history', l.id::text, l.org_id))::int
  from lawsuits.lawsuits l
  where l.history_state = 'asked'
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.djen_history' and j.key = l.id::text)
$$;
