-- lawsuits.publication_read is due for every publication still waiting for its reading, or left reading, with no job
-- (E: the hourly net); what already passed of a lawsuit's history is read in the batch lane instead
-- (worker.reconcile_history_publication_read).
create or replace function worker.reconcile_publication_read() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.publication_read', p.id::text, p.org_id))::int
  from lawsuits.publications p
  where p.read_status in ('waiting', 'reading')
    and not (p.origin = 'history' and p.deadline_settled_at is not null)
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.publication_read' and j.key = p.id::text)
$$;
