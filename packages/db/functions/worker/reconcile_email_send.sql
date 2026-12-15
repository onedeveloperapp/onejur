-- ops.email_send is due for every e-mail notice still reserved: the notice holds what the message is written from
-- (params), so the send needs nothing the lost job carried. A notice older than notice_reconcile_hours (24 when unset)
-- is left alone: a message that late is no longer the one that was due.
create or replace function worker.reconcile_email_send() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('ops.email_send', n.id::text, n.org_id))::int
  from ops.outbound_notices n
  where n.state = 'reserved' and n.channel = 'email'
    and n.reserved_at > now() - make_interval(hours => coalesce((private.knobs() ->> 'notice_reconcile_hours')::int, 24))
    and not exists (select 1 from ops.jobs j where j.kind = 'ops.email_send' and j.key = n.id::text)
    -- A notice whose kind is a kind of work of its own (the accountant's package, fin.accountant_package) is sent by
    -- that job and found again by its own net.
    and not exists (select 1 from ops.job_kinds k where k.kind = n.kind)
$$;
