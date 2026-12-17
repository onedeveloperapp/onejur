-- "Reescrever" (parity MK-057): what a person wants changed in one block of a page, or in the whole page with no
-- block. OneJur writes it again (site.page_write) and checks it by the OAB's rule; the page keeps its words meanwhile.
-- The privacy page is the code's own text, never rewritten.
create or replace function api.site_page_rewrite(p_page uuid, p_block text, p_request text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  p site.site_pages;
  v_request text := btrim(coalesce(p_request, ''));
  v_block text := nullif(btrim(coalesce(p_block, '')), '');
begin
  select * into p from site.site_pages x where x.id = p_page and x.org_id = firm and x.gone_at is null for update;
  if not found then
    raise exception 'page_not_found' using errcode = 'P0002';
  end if;
  if p.role = 'privacidade' then
    raise exception 'privacy_fixed' using errcode = '22023';
  end if;
  if char_length(v_request) not between 3 and 600 or v_request ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then
    raise exception 'request_invalid' using errcode = '22023';
  end if;
  if v_block is not null and not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(p.content -> 'blocks') = 'array'
                                            then p.content -> 'blocks' else '[]'::jsonb end) b
    where b ->> 'key' = v_block) then
    raise exception 'block_unknown' using errcode = '22023';
  end if;
  update site.site_pages
  set rewrite_block = v_block, rewrite_request = v_request, rewrite_by = auth.uid(), rewrite_at = now(),
      content_state = case when content is null then 'waiting' else content_state end, updated_at = now()
  where id = p.id;
  perform private.enqueue('site.page_write', p.id::text, firm);
  perform private.record_audit('site.rewrite_asked', firm, 'site_page', p.id::text,
    jsonb_build_object('key', p.key, 'block', v_block));
end
$$;
