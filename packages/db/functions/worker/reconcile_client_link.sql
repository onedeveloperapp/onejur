-- The net of msg.client_link: a case in formation that owes a client's link on the WhatsApp and has no work waiting.
create or replace function worker.reconcile_client_link() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.client_link', c.id::text, c.org_id, '{}'::jsonb, now()))::int
  from cases.cases c
  where c.stage in ('intake', 'documents', 'signature')
    and exists (select 1 from private.links_owed(c.id))
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.client_link' and j.key = c.id::text
                    and j.state in ('queued', 'running'))
$$;
