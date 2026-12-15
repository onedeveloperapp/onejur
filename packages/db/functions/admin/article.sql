-- One article with its body, for the operator to write it again (parity SP-028, SP-029); null when it is gone.
create or replace function admin.article(p_article uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  return (select jsonb_build_object(
            'id', a.id, 'kind', a.kind, 'slug', a.slug, 'title', a.title, 'description', a.description,
            'body', a.body, 'group_id', a.group_id, 'author', a.author, 'tags', to_jsonb(a.tags),
            'position', a.position, 'state', a.state, 'published_at', a.published_at, 'updated_at', a.updated_at)
          from pub.articles a where a.id = p_article);
end
$$;
