-- The operator deletes a category of the help that holds no article (parity SP-028): one with articles is refused, so
-- an article never loses its category in silence. On the record.
create or replace function admin.article_group_delete(p_group uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old pub.article_groups;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select * into v_old from pub.article_groups g where g.id = p_group for update;
  if not found then
    raise exception 'article_group_not_found' using errcode = 'P0002';
  end if;
  if exists (select 1 from pub.articles a where a.group_id = v_old.id) then
    raise exception 'article_group_not_empty' using errcode = '22023';
  end if;
  delete from pub.article_groups where id = v_old.id;
  perform private.record_audit('admin.article_group_deleted', null, 'article_group', v_old.id::text,
    jsonb_build_object('slug', v_old.slug, 'name', v_old.name));
end
$$;
