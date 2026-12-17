-- The net of site.page_write (E, hourly): a page owed its words, or asked again by a person, with no job, gets one; one
-- whose writing failed, six hours later. Returns how many it enqueued.
create or replace function worker.reconcile_site_page_write() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('site.page_write', p.id::text, p.org_id))::int
  from site.site_pages p
  join site.sites s on s.org_id = p.org_id and s.build_asked_at is not null
  where p.gone_at is null and p.hidden_at is null and p.role <> 'privacidade'
    and (p.content_state in ('waiting', 'failed') or p.rewrite_request is not null)
    and (p.content_state <> 'failed' or p.updated_at < now() - interval '6 hours')
    and not exists (select 1 from ops.jobs j where j.kind = 'site.page_write' and j.key = p.id::text)
$$;
