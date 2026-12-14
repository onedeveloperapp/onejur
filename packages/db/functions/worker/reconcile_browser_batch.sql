-- filing.browser_batch is due for every batch approved for OneJur's browser, or one whose runner went quiet for fifteen
-- minutes, with no job (E: the hourly net).
create or replace function worker.reconcile_browser_batch() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.browser_batch', b.id::text, b.org_id))::int
  from filing.batches b
  where b.way = 'browser'
    and (b.status = 'approved' or (b.status in ('running', 'waiting') and b.claimed_at < now() - interval '15 minutes'))
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.browser_batch' and j.key = b.id::text)
$$;
