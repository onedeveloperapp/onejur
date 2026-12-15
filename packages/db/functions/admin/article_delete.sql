-- The operator deletes an article (parity SP-028, SP-029): it leaves the site at once if it was there. The record keeps
-- its kind, address and title, never its text. Returns whether what the site shows changed.
create or replace function admin.article_delete(p_article uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old pub.articles;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  delete from pub.articles a where a.id = p_article returning * into v_old;
  if not found then
    raise exception 'article_not_found' using errcode = 'P0002';
  end if;
  perform private.record_audit('admin.article_deleted', null, 'article', v_old.id::text,
    jsonb_build_object('kind', v_old.kind, 'slug', v_old.slug, 'title', v_old.title,
                       'published', v_old.state = 'published'));
  return jsonb_build_object('live', v_old.state = 'published');
end
$$;
