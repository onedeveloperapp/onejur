-- The net of mkt.followup_send (I): a card whose next message of remarketing is waiting and has no job gets one at its
-- own instant. Returns how many it enqueued.
create or replace function worker.reconcile_followup_send() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.followup_send', f.id::text, f.org_id, '{}'::jsonb, greatest(f.followup_next_at, now())))::int
  from mkt.funnel_cards f
  where f.followup_state = 'waiting' and f.followup_next_at is not null
    and not exists (select 1 from ops.jobs j where j.kind = 'mkt.followup_send' and j.key = f.id::text)
$$;
