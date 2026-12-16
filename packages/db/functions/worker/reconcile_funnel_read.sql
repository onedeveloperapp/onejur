-- The net of mkt.funnel_read (rule 6): an open card no person has, with the firm's own stages ahead, whose person wrote
-- after the last reading and more than two minutes ago, is read again. Returns how many it enqueued.
create or replace function worker.reconcile_funnel_read() returns int
language sql volatile security definer set search_path = ''
as $$
  with due as (
    select f.id, f.org_id from mkt.funnel_cards f
    join msg.conversations c on c.id = f.conversation_id
    join mkt.funnel_stages cur on cur.id = f.stage_id
    where f.outcome is null and not f.held_by_person
      and c.last_inbound_at > coalesce(f.read_until, f.opened_at - interval '1 hour')
      and c.last_inbound_at < now() - interval '2 minutes'
      and exists (select 1 from mkt.funnel_stages s
                  where s.area_id = f.area_id and s.removed_at is null and s.key is null and s.rule is not null
                    and s.position > cur.position and s.id is distinct from f.refused_stage_id)
      and not exists (select 1 from ops.jobs j where j.kind = 'mkt.funnel_read' and j.key = f.id::text)
    order by c.last_inbound_at
    limit 200
  )
  select count(private.enqueue('mkt.funnel_read', d.id::text, d.org_id, '{}'::jsonb, now()))::int from due d
$$;
