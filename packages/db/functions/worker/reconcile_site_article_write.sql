-- The net of site.article_write (E, hourly): an article owed its words with no job gets one; one whose writing
-- failed, six hours later. Returns how many it enqueued.
create or replace function worker.reconcile_site_article_write() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('site.article_write', a.id::text, a.org_id))::int
  from site.site_articles a
  where (a.state = 'writing' or (a.state = 'failed' and a.updated_at < now() - interval '6 hours'))
    and not exists (select 1 from ops.jobs j where j.kind = 'site.article_write' and j.key = a.id::text)
$$;
