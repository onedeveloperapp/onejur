-- lawsuits.history_publication_read is due for every publication of a lawsuit's history that already passed (entered
-- resolved) and is still waiting for OneJur's reading, or left reading, with no job (E: the hourly net; D31).
create or replace function worker.reconcile_history_publication_read() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.history_publication_read', p.id::text, p.org_id))::int
  from lawsuits.publications p
  where p.read_status in ('waiting', 'reading')
    and p.origin = 'history' and p.deadline_settled_at is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.history_publication_read' and j.key = p.id::text)
$$;
