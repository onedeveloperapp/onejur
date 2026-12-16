-- The net of mkt.followup_settle (E and I): a card due for more than a minute, or waiting to be lost, with no job gets
-- one, the loss at its own instant. Returns how many it enqueued.
create or replace function worker.reconcile_followup_settle() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.followup_settle', f.id::text, f.org_id, '{}'::jsonb,
                               case when f.followup_due_at is not null then now()
                                    else greatest(f.followup_lose_at, now()) end))::int
  from mkt.funnel_cards f
  where ((f.followup_due_at is not null and f.followup_due_at < now() - interval '1 minute')
         or (f.followup_state = 'ending' and f.followup_lose_at is not null))
    and not exists (select 1 from ops.jobs j where j.kind = 'mkt.followup_settle' and j.key = f.id::text)
$$;
