-- The operator writes an article of the help or the blog, or writes one again (parity SP-028, SP-029; D13): a new one
-- is a draft, at the end of its category; the kind never changes; the address of a published article never changes
-- (its links would stop answering: it is taken off the site first). A help article has its category and no author nor
-- tags; a post has no category. Markdown is kept as typed: the site draws it as data, never as HTML. On the record.
-- Returns the id, whether anything changed, and whether what the site shows changed (the command then moves the tag
-- site:artigos).
create or replace function admin.article_save(
  p_article uuid, p_kind text, p_slug text, p_title text, p_description text, p_body text, p_group uuid,
  p_author text, p_tags text[]
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old pub.articles;
  v_kind text;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_description text := btrim(coalesce(p_description, ''));
  v_body text := coalesce(p_body, '');
  v_group uuid := p_group;
  v_author text := nullif(btrim(coalesce(p_author, '')), '');
  v_tags text[] := '{}';
  v_position int;
  v_id uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_article is not null then
    select * into v_old from pub.articles a where a.id = p_article for update;
    if not found then
      raise exception 'article_not_found' using errcode = 'P0002';
    end if;
    v_kind := v_old.kind;
  else
    v_kind := p_kind;
  end if;
  if v_kind is null or v_kind not in ('help', 'blog') then
    raise exception 'article_kind_invalid' using errcode = '22023';
  end if;
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) > 120 then
    raise exception 'article_slug_invalid' using errcode = '22023';
  end if;
  if char_length(v_title) not between 3 and 140 then
    raise exception 'article_title_invalid' using errcode = '22023';
  end if;
  if char_length(v_description) not between 20 and 200 then
    raise exception 'article_description_invalid' using errcode = '22023';
  end if;
  if char_length(v_body) > 60000 then
    raise exception 'article_body_invalid' using errcode = '22023';
  end if;
  if v_kind = 'help' then
    v_author := null;
    if v_group is null then
      raise exception 'article_group_required' using errcode = '22023';
    end if;
    if not exists (select 1 from pub.article_groups g where g.id = v_group) then
      raise exception 'article_group_not_found' using errcode = 'P0002';
    end if;
  else
    v_group := null;
    if v_author is not null and char_length(v_author) not between 2 and 80 then
      raise exception 'article_author_invalid' using errcode = '22023';
    end if;
    -- Each tag once, in the order typed, blank ones dropped.
    select coalesce(array_agg(s.tag order by s.first), '{}') into v_tags
    from (select btrim(u.tag) as tag, min(u.n) as first
          from unnest(coalesce(p_tags, '{}')) with ordinality as u(tag, n)
          where btrim(u.tag) <> ''
          group by btrim(u.tag)) s;
    if cardinality(v_tags) > 8 or exists (select 1 from unnest(v_tags) t where char_length(t) > 40) then
      raise exception 'article_tags_invalid' using errcode = '22023';
    end if;
  end if;
  if v_old.id is not null and v_old.state = 'published' and v_old.slug <> v_slug then
    raise exception 'article_slug_locked' using errcode = '22023';
  end if;
  if exists (select 1 from pub.articles a
             where a.kind = v_kind and a.locale = 'pt-BR' and a.slug = v_slug and a.id is distinct from p_article) then
    raise exception 'article_slug_taken' using errcode = '23505';
  end if;

  if v_old.id is null then
    select coalesce(max(a.position), 0) + 1 into v_position
    from pub.articles a where a.kind = v_kind and a.group_id is not distinct from v_group;
    insert into pub.articles (kind, slug, title, description, body, group_id, author, tags, position, created_by)
    values (v_kind, v_slug, v_title, v_description, v_body, v_group, v_author, v_tags, v_position, auth.uid())
    returning id into v_id;
    perform private.record_audit('admin.article_created', null, 'article', v_id::text,
      jsonb_build_object('kind', v_kind, 'slug', v_slug));
    return jsonb_build_object('id', v_id, 'changed', true, 'live', false);
  end if;

  if (v_old.slug, v_old.title, v_old.description, v_old.body, v_old.group_id, v_old.author, v_old.tags)
     is not distinct from (v_slug, v_title, v_description, v_body, v_group, v_author, v_tags) then
    return jsonb_build_object('id', v_old.id, 'changed', false, 'live', false);
  end if;
  v_position := v_old.position;
  if v_old.group_id is distinct from v_group then
    select coalesce(max(a.position), 0) + 1 into v_position
    from pub.articles a where a.kind = v_kind and a.group_id is not distinct from v_group;
  end if;
  update pub.articles
  set slug = v_slug, title = v_title, description = v_description, body = v_body, group_id = v_group,
      author = v_author, tags = v_tags, position = v_position, updated_at = now()
  where id = v_old.id;
  perform private.record_audit('admin.article_saved', null, 'article', v_old.id::text,
    jsonb_build_object('kind', v_kind, 'slug', v_slug, 'published', v_old.state = 'published',
                       'body', v_old.body is distinct from v_body));
  return jsonb_build_object('id', v_old.id, 'changed', true, 'live', v_old.state = 'published');
end
$$;
