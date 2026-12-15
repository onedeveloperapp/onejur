-- The operator moves a category of the help one place up (-1) or down (1) (parity SP-028): the order is written again
-- from 1. On the record. Returns whether it moved, and whether what the site shows changed (either category had a
-- published article).
create or replace function admin.article_group_move(p_group uuid, p_step int) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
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
  perform 1 from pub.article_groups g for update;
  select array_agg(g.id order by g.position, g.name, g.id) into v_ids from pub.article_groups g;
  v_at := array_position(v_ids, p_group);
  if v_at is null then
    raise exception 'article_group_not_found' using errcode = 'P0002';
  end if;
  if v_at + p_step < 1 or v_at + p_step > cardinality(v_ids) then
    return jsonb_build_object('changed', false, 'live', false);
  end if;
  v_other := v_ids[v_at + p_step];
  v_ids[v_at + p_step] := p_group;
  v_ids[v_at] := v_other;
  update pub.article_groups g set position = o.n
  from unnest(v_ids) with ordinality as o(id, n)
  where g.id = o.id and g.position is distinct from o.n;
  perform private.record_audit('admin.article_group_moved', null, 'article_group', p_group::text,
    jsonb_build_object('step', p_step));
  return jsonb_build_object('changed', true,
    'live', exists (select 1 from pub.articles a where a.group_id in (p_group, v_other) and a.state = 'published'));
end
$$;
