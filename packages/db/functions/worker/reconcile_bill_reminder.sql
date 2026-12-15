-- fin.bill_reminder is due for every bill whose stored instant came (fin.bills.remind_next_at) and has no job (I: the
-- tick's net; the trigger on fin.bills enqueues the job whenever the instant is written).
create or replace function worker.reconcile_bill_reminder() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('fin.bill_reminder', b.id::text, b.org_id, '{}'::jsonb, b.remind_next_at))::int
  from fin.bills b
  where b.remind_next_at <= now()
    and not exists (select 1 from ops.jobs j where j.kind = 'fin.bill_reminder' and j.key = b.id::text
                    and j.state in ('queued', 'running'))
$$;
