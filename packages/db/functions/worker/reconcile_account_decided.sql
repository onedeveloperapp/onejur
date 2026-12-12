-- cases.account_decided is due for every decided approval whose order still waits for it (E: the hourly net).
create or replace function worker.reconcile_account_decided() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('cases.account_decided', a.id::text, a.org_id, jsonb_build_object('approval', a.id), now()))::int
  from cases.account_order o join ai.approvals a on a.id = o.approval_id
  where o.state = 'to_approve' and a.status <> 'pending'
    and not exists (select 1 from ops.jobs j where j.kind = 'cases.account_decided' and j.key = a.id::text)
$$;
