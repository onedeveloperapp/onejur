-- The net of msg.signature_link: a case with an open envelope whose link is still owed on the WhatsApp and no work
-- waiting.
create or replace function worker.reconcile_signature_link() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('msg.signature_link', k.case_id::text, k.org_id, '{}'::jsonb, now()))::int
  from (select distinct e.case_id, e.org_id from docs.signature_envelopes e where e.state = 'open') k
  where exists (select 1 from private.signature_links_owed(k.case_id))
    and not exists (select 1 from ops.jobs j where j.kind = 'msg.signature_link' and j.key = k.case_id::text
                    and j.state in ('queued', 'running'))
$$;
