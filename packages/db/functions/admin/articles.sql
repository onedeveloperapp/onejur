-- The help's categories and every article of the help and the blog, drafts included, without their bodies (parity
-- SP-028, SP-029; D13): the operator's console of the articles, at aal2 alone. Each category says how many articles
-- it holds and how many are published; the help's articles in their order, the blog's newest first.
create or replace function admin.articles() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'slug', g.slug, 'name', g.name, 'position', g.position,
               'articles', (select count(*)::int from pub.articles a where a.group_id = g.id),
               'published', (select count(*)::int from pub.articles a where a.group_id = g.id and a.state = 'published'))
             order by g.position, g.name, g.id)
      from pub.article_groups g), '[]'::jsonb),
    'articles', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'kind', a.kind, 'slug', a.slug, 'title', a.title, 'description', a.description,
               'group_id', a.group_id, 'author', a.author, 'tags', to_jsonb(a.tags), 'position', a.position,
               'state', a.state, 'published_at', a.published_at, 'updated_at', a.updated_at,
               'created_at', a.created_at, 'empty', btrim(a.body) = '')
             order by a.kind, case when a.kind = 'blog' then coalesce(a.published_at, a.updated_at) end desc nulls last,
                      a.position, a.title, a.id)
      from pub.articles a), '[]'::jsonb));
end
$$;
