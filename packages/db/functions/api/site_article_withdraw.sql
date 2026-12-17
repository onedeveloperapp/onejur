-- An article taken off the firm's site, or one not yet approved given up (parity MK-059): by who publishes, or by the
-- lawyer who signs it. Its subject may be asked again.
create or replace function api.site_article_withdraw(p_article uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_person();
  a site.site_articles;
begin
  select * into a from site.site_articles x where x.id = p_article and x.org_id = firm for update;
  if not found then
    raise exception 'article_not_found' using errcode = 'P0002';
  end if;
  if a.author_id is distinct from auth.uid()
     and not (private.firm_role() in ('owner', 'admin') or private.decides()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if a.state = 'withdrawn' then
    return;
  end if;
  update site.site_articles
  set state = 'withdrawn', withdrawn_at = now(), withdrawn_by = auth.uid(), approved_at = null, updated_at = now()
  where id = a.id;
  if a.state = 'approved' then
    perform private.site_changed(firm);
    perform private.site_map_soon(firm);
  end if;
  perform private.record_audit('site.article_withdrawn', firm, 'site_article', a.id::text,
    jsonb_build_object('was', a.state));
  perform private.site_attention(firm);
end
$$;
