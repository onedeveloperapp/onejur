-- What every page of the public site shows of the platform (parity SP-011 to SP-014): the company that runs OneJur
-- (hidden while empty), the site's main action (D5), where OneJur's own support answers, and whether the help and
-- the blog have a published article (their links hidden until then, D13). Read by the server at the site's build and
-- when an operator's command moves its tag, never on a visit.
create or replace function api.site_frame() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'company', coalesce((select s.value from ref.settings s where s.key = 'site_company'), '{}'::jsonb),
    'stage', coalesce((select s.value #>> '{}' from ref.settings s where s.key = 'site_stage'), 'contact'),
    'support', coalesce((select s.value from ref.settings s where s.key = 'support'), '{}'::jsonb),
    -- A help article counts only in a category, as the help's own reads list it.
    'help', exists (select 1 from pub.articles a join pub.article_groups g on g.id = a.group_id
                    where a.kind = 'help' and a.state = 'published'),
    'blog', exists (select 1 from pub.articles a where a.kind = 'blog' and a.state = 'published')
  )
$$;
