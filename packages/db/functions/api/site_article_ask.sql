-- Who publishes asks OneJur for an article of the firm's site on a subject people asked the attendance (parity MK-059),
-- signed by a partner or a lawyer at the OAB who agreed to appear on the site. OneJur writes it (site.article_write),
-- checks it by the OAB's rule, and waits for that lawyer's yes. Returns the article.
create or replace function api.site_article_ask(p_area uuid, p_topic_key text, p_author uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  t record;
  v_id uuid;
begin
  if not exists (select 1 from site.sites s where s.org_id = firm and s.build_asked_at is not null) then
    raise exception 'site_not_built' using errcode = '22023';
  end if;
  select * into t from private.site_topics(firm) x where x.area_id = p_area and x.topic_key = p_topic_key;
  if t.topic_key is null then
    raise exception 'topic_unknown' using errcode = 'P0002';
  end if;
  if not private.site_author_ok(firm, p_author) then
    raise exception 'author_invalid' using errcode = '22023';
  end if;
  insert into site.site_articles (org_id, area_id, topic_key, question, asked, author_id, created_by)
  values (firm, p_area, p_topic_key, left(t.title, 160), t.asked, p_author, auth.uid())
  returning id into v_id;
  perform private.enqueue('site.article_write', v_id::text, firm);
  perform private.record_audit('site.article_asked', firm, 'site_article', v_id::text,
    jsonb_build_object('area', p_area, 'topic', p_topic_key, 'asked', t.asked, 'author', p_author));
  return v_id;
end
$$;
