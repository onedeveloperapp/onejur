-- The published articles of one kind, without their bodies (parity SP-007, SP-008; D13): the help's by its category
-- and their order, each with its category; the blog's newest first, the 50 newest. A help article whose category is
-- gone is left out. Read by the server at the site's build and when an operator's command moves the tag site:artigos,
-- never on a visit. The update day is the later of the last edit and the publication.
create or replace function api.site_articles(p_kind text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(x.item order by x.n), '[]'::jsonb)
  from (
    select row_number() over (
             order by case when a.kind = 'blog' then a.published_at end desc nulls last,
                      g.position, g.name, a.position, a.title, a.id) as n,
           jsonb_build_object('slug', a.slug, 'title', a.title, 'description', a.description,
                              'group', g.slug, 'group_name', g.name, 'author', a.author, 'tags', to_jsonb(a.tags),
                              'published_at', a.published_at,
                              'updated_at', greatest(a.updated_at, a.published_at)) as item
    from pub.articles a
    left join pub.article_groups g on g.id = a.group_id
    where a.kind = p_kind and a.state = 'published' and (a.kind = 'blog' or g.id is not null)
    order by n
    limit case when p_kind = 'blog' then 50 else 1000 end
  ) x
$$;
