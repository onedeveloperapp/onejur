-- filing.mni_batch is due for every batch approved for the court's channel, or one whose runner went quiet for fifteen
-- minutes, with no job (E: the hourly net).
create or replace function worker.reconcile_mni_batch() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('filing.mni_batch', b.id::text, b.org_id))::int
  from filing.batches b
  where b.way = 'mni'
    and (b.status = 'approved' or (b.status in ('running', 'waiting') and b.claimed_at < now() - interval '15 minutes'))
    and not exists (select 1 from ops.jobs j where j.kind = 'filing.mni_batch' and j.key = b.id::text)
$$;
