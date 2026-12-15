-- One published article by its kind and address, with its body (parity SP-007, SP-008): null when none is published
-- there, so the page answers a real 404. A help article brings up to four neighbours of its category, the nearest in
-- its order first; a post brings none. Read by the server under the tag site:artigos, never on a visit.
create or replace function api.site_article(p_kind text, p_slug text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'slug', a.slug, 'title', a.title, 'description', a.description, 'body', a.body,
    'group', g.slug, 'group_name', g.name, 'author', a.author, 'tags', to_jsonb(a.tags),
    'published_at', a.published_at, 'updated_at', greatest(a.updated_at, a.published_at),
    'neighbours', coalesce((
      select jsonb_agg(jsonb_build_object('slug', n.slug, 'title', n.title, 'description', n.description)
                       order by n.position, n.title, n.id)
      from (select x.slug, x.title, x.description, x.position, x.id
            from pub.articles x
            where a.kind = 'help' and x.kind = 'help' and x.state = 'published' and x.group_id = a.group_id
              and x.id <> a.id
            order by abs(x.position - a.position), x.position, x.title, x.id
            limit 4) n), '[]'::jsonb))
  from pub.articles a
  left join pub.article_groups g on g.id = a.group_id
  where a.kind = p_kind and a.slug = p_slug and a.state = 'published' and (a.kind = 'blog' or g.id is not null)
$$;
