-- An article of the firm's site given to another lawyer to sign, before any yes (parity MK-059): by who publishes, to a
-- partner or a lawyer at the OAB who agreed to appear on the site. The line goes to the new one.
create or replace function api.site_article_author(p_article uuid, p_author uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  a site.site_articles;
begin
  select * into a from site.site_articles x where x.id = p_article and x.org_id = firm for update;
  if not found then
    raise exception 'article_not_found' using errcode = 'P0002';
  end if;
  if a.state not in ('writing', 'waiting', 'failed') then
    raise exception 'not_waiting' using errcode = '22023';
  end if;
  if not private.site_author_ok(firm, p_author) then
    raise exception 'author_invalid' using errcode = '22023';
  end if;
  if a.author_id = p_author then
    return;
  end if;
  update site.site_articles set author_id = p_author, updated_at = now() where id = a.id;
  perform private.record_audit('site.article_author_set', firm, 'site_article', a.id::text,
    jsonb_build_object('from', a.author_id, 'to', p_author));
  perform private.site_attention(firm);
end
$$;
