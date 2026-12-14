-- lawsuits.outcome_read is due for every publication of a lawsuit triaged as a decision, a payment or a notice, not
-- read for its outcome, with no job (E: the hourly net).
create or replace function worker.reconcile_outcome_read() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.outcome_read', p.id::text, p.org_id))::int
  from lawsuits.publications p
  where p.lawsuit_id is not null and p.active and p.outcome_read_at is null
    and p.category in ('decisao', 'pagamento', 'ciencia')
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.outcome_read' and j.key = p.id::text)
$$;
