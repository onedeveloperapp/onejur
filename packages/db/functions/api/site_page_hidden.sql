-- An area's page taken out of the firm's site, or put back (parity MK-057): the area stays the firm's; only its page
-- leaves the site, its menu and the home. Put back, a page never written is written.
create or replace function api.site_page_hidden(p_page uuid, p_hidden boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  p site.site_pages;
begin
  select * into p from site.site_pages x where x.id = p_page and x.org_id = firm and x.gone_at is null for update;
  if not found then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;
  if p.role <> 'area' then
    raise exception 'not_area' using errcode = '22023';
  end if;
  if (p.hidden_at is not null) = coalesce(p_hidden, false) then
    return;
  end if;
  update site.site_pages
  set hidden_at = case when p_hidden then now() end, hidden_by = case when p_hidden then auth.uid() end,
      updated_at = now()
  where id = p.id;
  if not p_hidden and p.content is null then
    perform private.enqueue('site.page_write', p.id::text, firm);
  end if;
  perform private.site_changed(firm);
  perform private.record_audit(case when p_hidden then 'site.page_hidden' else 'site.page_shown' end, firm,
    'site_page', p.id::text, jsonb_build_object('key', p.key));
  perform private.site_stage_sync(firm);
  perform private.site_attention(firm);
end
$$;
