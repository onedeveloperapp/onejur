-- The operator moves a help article one place up (-1) or down (1) in its category (parity SP-028): the category's
-- order is written again from 1, so two articles never share a place. A post is not moved (the blog goes newest first).
-- On the record. Returns whether it moved, and whether what the site shows changed (a published one moved).
create or replace function admin.article_move(p_article uuid, p_step int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old pub.articles;
  v_ids uuid[];
  v_at int;
  v_other uuid;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_step is null or p_step not in (-1, 1) then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select * into v_old from pub.articles a where a.id = p_article;
  if not found then
    raise exception 'article_not_found' using errcode = 'P0002';
  end if;
  if v_old.kind <> 'help' then
    raise exception 'invalid' using errcode = '22023';
  end if;
  perform 1 from pub.articles a where a.kind = 'help' and a.group_id is not distinct from v_old.group_id for update;
  select array_agg(a.id order by a.position, a.title, a.id) into v_ids
  from pub.articles a where a.kind = 'help' and a.group_id is not distinct from v_old.group_id;
  v_at := array_position(v_ids, v_old.id);
  if v_at + p_step < 1 or v_at + p_step > cardinality(v_ids) then
    return jsonb_build_object('changed', false, 'live', false);
  end if;
  v_other := v_ids[v_at + p_step];
  v_ids[v_at + p_step] := v_old.id;
  v_ids[v_at] := v_other;
  update pub.articles a set position = o.n
  from unnest(v_ids) with ordinality as o(id, n)
  where a.id = o.id and a.position is distinct from o.n;
  perform private.record_audit('admin.article_moved', null, 'article', v_old.id::text,
    jsonb_build_object('slug', v_old.slug, 'step', p_step));
  return jsonb_build_object('changed', true,
    'live', exists (select 1 from pub.articles a where a.id in (v_old.id, v_other) and a.state = 'published'));
end
$$;
