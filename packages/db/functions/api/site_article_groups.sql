-- The help's categories that have a published article, in their order, with how many (parity SP-007): a category with
-- none is never drawn on the site. Read by the server with the help's articles, under the tag site:artigos.
create or replace function api.site_article_groups() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', g.slug, 'name', g.name, 'count', c.count)
                            order by g.position, g.name, g.id), '[]'::jsonb)
  from pub.article_groups g
  join lateral (select count(*)::int as count from pub.articles a
                where a.group_id = g.id and a.kind = 'help' and a.state = 'published') c on c.count > 0
$$;
