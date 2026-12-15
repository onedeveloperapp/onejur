-- The operator puts an article on the site or takes it off (parity SP-028, SP-029; D13): the day of publication is
-- written here, and cleared when it leaves. An article with no text is not published, nor a help article with no
-- category. On the record. Returns whether it changed; when it did, what the site shows changed too.
create or replace function admin.article_publish(p_article uuid, p_publish boolean) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_old pub.articles;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  if p_publish is null then
    raise exception 'invalid' using errcode = '22023';
  end if;
  select * into v_old from pub.articles a where a.id = p_article for update;
  if not found then
    raise exception 'article_not_found' using errcode = 'P0002';
  end if;
  if p_publish = (v_old.state = 'published') then
    return jsonb_build_object('changed', false, 'live', false);
  end if;
  if p_publish then
    if btrim(v_old.body) = '' then
      raise exception 'article_body_empty' using errcode = '22023';
    end if;
    if v_old.kind = 'help' and v_old.group_id is null then
      raise exception 'article_group_required' using errcode = '22023';
    end if;
    update pub.articles set state = 'published', published_at = now() where id = v_old.id;
  else
    update pub.articles set state = 'draft', published_at = null where id = v_old.id;
  end if;
  perform private.record_audit(case when p_publish then 'admin.article_published' else 'admin.article_unpublished' end,
    null, 'article', v_old.id::text, jsonb_build_object('kind', v_old.kind, 'slug', v_old.slug));
  return jsonb_build_object('changed', true, 'live', true);
end
$$;
