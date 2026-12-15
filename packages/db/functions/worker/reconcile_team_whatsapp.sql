-- The net of msg.team_whatsapp (the user, 2026-12-15): a line reserved for a person's WhatsApp in the last day whose
-- work was lost is asked again; an older one is no longer worth the message.
create or replace function worker.reconcile_team_whatsapp() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.team_whatsapp', o.id::text, o.org_id, '{}'::jsonb, now()))::int
  from ops.outbound_notices o
  where o.kind = 'msg.team_whatsapp' and o.state = 'reserved' and o.reserved_at > now() - interval '1 day'
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.team_whatsapp' and j.key = o.id::text
                    and j.state in ('queued', 'running'))
$$;
