-- mkt.cost_channel_propose is due for every cost of marketing of the last year with no channel nor proposal, not left
-- to a person, with no job for it, never asked of the AI or asked more than a day ago (E: the hourly net; the command of
-- the books that writes the cost enqueues it in its transaction, and a reading that gave nothing asks again itself).
create or replace function worker.reconcile_cost_channel_propose() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('mkt.cost_channel_propose', m.kind || ':' || m.id::text, m.org_id))::int
  from private.marketing_costs(null, private.brasilia_today() - 365) m
  left join mkt.cost_channels x on x.id = m.row_id
  where m.channel is null and m.proposed_channel is null and not coalesce(m.ai_failed, false)
    and (x.ai_asked_at is null or x.ai_asked_at < now() - interval '1 day')
    and not exists (select 1 from ops.jobs j
                    where j.kind = 'mkt.cost_channel_propose' and j.key = m.kind || ':' || m.id::text)
$$;
