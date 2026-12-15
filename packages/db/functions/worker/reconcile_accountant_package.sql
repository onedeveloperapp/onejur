-- fin.accountant_package is due for every package still reserved whose job was lost (E: the hourly net): the notice
-- holds the month and who sent it, so the send needs nothing the job carried. One older than notice_reconcile_hours is
-- left alone, as the platform's e-mails are.
create or replace function worker.reconcile_accountant_package() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.accountant_package', n.id::text, n.org_id))::int
  from ops.outbound_notices n
  where n.kind = 'fin.accountant_package' and n.state = 'reserved'
    and n.reserved_at > now() - make_interval(hours => coalesce((private.knobs() ->> 'notice_reconcile_hours')::int, 24))
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.accountant_package' and j.key = n.id::text)
$$;
