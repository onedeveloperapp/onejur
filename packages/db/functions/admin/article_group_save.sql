-- The operator creates a category of the help or renames one (parity SP-028; D13): a new one goes at the end. On the
-- record. Returns the id, whether anything changed, and whether what the site shows changed (a category with a
-- published article).
create or replace function admin.article_group_save(p_group uuid, p_slug text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old pub.article_groups;
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_id uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_group is not null then
    select * into v_old from pub.article_groups g where g.id = p_group for update;
    if not found then
      raise exception 'article_group_not_found' using errcode = 'P0002';
    end if;
  end if;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'article_group_name_invalid' using errcode = '22023';
  end if;
  if v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(v_slug) > 80 then
    raise exception 'article_group_slug_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from pub.article_groups g where g.slug = v_slug and g.id is distinct from p_group) then
    raise exception 'article_group_slug_taken' using errcode = '23505';
  end if;
  if v_old.id is null then
    insert into pub.article_groups (slug, name, position)
    values (v_slug, v_name, (select coalesce(max(g.position), 0) + 1 from pub.article_groups g))
    returning id into v_id;
    perform private.record_audit('admin.article_group_saved', null, 'article_group', v_id::text,
      jsonb_build_object('slug', v_slug, 'created', true));
    return jsonb_build_object('id', v_id, 'changed', true, 'live', false);
  end if;
  if (v_old.slug, v_old.name) is not distinct from (v_slug, v_name) then
    return jsonb_build_object('id', v_old.id, 'changed', false, 'live', false);
  end if;
  update pub.article_groups set slug = v_slug, name = v_name where id = v_old.id;
  perform private.record_audit('admin.article_group_saved', null, 'article_group', v_old.id::text,
    jsonb_build_object('slug', v_slug, 'created', false));
  return jsonb_build_object('id', v_old.id, 'changed', true,
    'live', exists (select 1 from pub.articles a where a.group_id = v_old.id and a.state = 'published'));
end
$$;
