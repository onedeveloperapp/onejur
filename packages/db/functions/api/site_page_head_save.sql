-- A person's title and description of a page for Google (parity MK-057): kept from then on, never the same as another
-- page's (a search shows only one of two pages that say the same). With neither, the page goes back to OneJur's.
create or replace function api.site_page_head_save(p_page uuid, p_title text, p_description text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  p site.site_pages;
  v_title text := regexp_replace(btrim(coalesce(p_title, '')), '\s+', ' ', 'g');
  v_description text := regexp_replace(btrim(coalesce(p_description, '')), '\s+', ' ', 'g');
begin
  select * into p from site.site_pages x where x.id = p_page and x.org_id = firm and x.gone_at is null for update;
  if not found then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;
  if v_title = '' and v_description = '' then
    update site.site_pages set head_by = 'onejur', head_by_person = null, updated_at = now() where id = p.id;
    perform private.enqueue('site.map_sync', firm::text, firm);
  else
    if char_length(v_title) not between 1 and 60 or v_title ~ '[[:cntrl:]]' then
      raise exception 'title_invalid' using errcode = '22023';
    end if;
    if char_length(v_description) not between 1 and 155 or v_description ~ '[[:cntrl:]]' then
      raise exception 'description_invalid' using errcode = '22023';
    end if;
    if exists (select 1 from site.site_pages x where x.org_id = firm and x.id <> p.id and x.gone_at is null
               and lower(x.title) = lower(v_title)) then
      raise exception 'title_repeated' using errcode = '23505';
    end if;
    if exists (select 1 from site.site_pages x where x.org_id = firm and x.id <> p.id and x.gone_at is null
               and lower(x.description) = lower(v_description)) then
      raise exception 'description_repeated' using errcode = '23505';
    end if;
    update site.site_pages
    set title = v_title, description = v_description, head_by = 'person', head_by_person = auth.uid(),
        updated_at = now()
    where id = p.id;
  end if;
  perform private.site_changed(firm);
  perform private.record_audit('site.page_head_saved', firm, 'site_page', p.id::text,
    jsonb_build_object('key', p.key, 'onejur', v_title = '' and v_description = ''));
  perform private.site_attention(firm);
end
$$;
