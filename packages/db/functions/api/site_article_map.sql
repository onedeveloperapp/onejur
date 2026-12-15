-- Every published article of both kinds, with its update day, for the site's map (parity SP-018): the address and the
-- day only. Read by the server under the tag site:artigos.
create or replace function api.site_article_map() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('kind', a.kind, 'slug', a.slug,
                                               'updated_at', greatest(a.updated_at, a.published_at))
                            order by a.kind, a.slug), '[]'::jsonb)
  from pub.articles a
  where a.state = 'published' and (a.kind = 'blog' or a.group_id is not null)
$$;
