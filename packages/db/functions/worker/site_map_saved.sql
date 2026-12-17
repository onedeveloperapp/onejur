-- The map of a firm's site as @onejur/site drew it (parity MK-056; site.map_sync), kept in the transaction that ends
-- the job: each page OneJur writes (and the privacy page, the code's own text) by its key, a new one owed its words
-- (site.page_write), one that came back written again when it never was, one no longer in the map gone (an area
-- removed, the team with nobody who agreed); a title or a description a person wrote is never changed here. A change
-- to a published site, and a fact it shows that changed (p_facts_hash, read with the facts the map was drawn from),
-- wait for who publishes. p_pages [{key, role, ref, path, title, description}]. Answers what it did.
create or replace function worker.site_map_saved(p_org uuid, p_pages jsonb, p_facts_hash text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s site.sites;
  x jsonb;
  p site.site_pages;
  v_changed boolean := false;
  v_keys text[] := '{}';
begin
  select * into s from site.sites y where y.org_id = p_org for update;
  if not found or s.build_asked_at is null then
    return 'gone';
  end if;
  if jsonb_typeof(p_pages) is distinct from 'array' or jsonb_array_length(p_pages) > 80 then
    raise exception 'output_invalid' using errcode = '22023';
  end if;
  for x in select e.value from jsonb_array_elements(p_pages) e loop
    v_keys := v_keys || (x ->> 'key');
    select * into p from site.site_pages y where y.org_id = p_org and y.key = x ->> 'key' for update;
    if not found then
      insert into site.site_pages (org_id, key, role, ref, path, title, description, content_state, written_at)
      values (p_org, x ->> 'key', x ->> 'role', (x ->> 'ref')::uuid, x ->> 'path', x ->> 'title', x ->> 'description',
              case when x ->> 'role' = 'privacidade' then 'written' else 'waiting' end,
              case when x ->> 'role' = 'privacidade' then now() end)
      returning * into p;
      if p.role <> 'privacidade' then
        perform private.enqueue('site.page_write', p.id::text, p_org);
      end if;
      v_changed := true;
    else
      if p.gone_at is not null or p.path is distinct from x ->> 'path' or p.ref is distinct from (x ->> 'ref')::uuid
         or (p.head_by = 'onejur' and (p.title is distinct from x ->> 'title'
                                       or p.description is distinct from x ->> 'description')) then
        v_changed := true;
      end if;
      update site.site_pages
      set role = x ->> 'role', ref = (x ->> 'ref')::uuid, path = x ->> 'path',
          title = case when head_by = 'onejur' then x ->> 'title' else title end,
          description = case when head_by = 'onejur' then x ->> 'description' else description end,
          gone_at = null,
          content_state = case when gone_at is not null and content is null and role <> 'privacidade' then 'waiting'
                               else content_state end,
          asked_at = case when gone_at is not null and content is null then now() else asked_at end,
          updated_at = now()
      where id = p.id;
      if p.gone_at is not null and p.content is null and p.role <> 'privacidade' then
        perform private.enqueue('site.page_write', p.id::text, p_org);
      end if;
    end if;
  end loop;
  if s.map_facts is not null and s.map_facts is distinct from p_facts_hash then
    v_changed := true;
  end if;
  update site.sites set map_facts = p_facts_hash, updated_at = now() where org_id = p_org;
  update site.site_pages y set gone_at = now(), updated_at = now()
  where y.org_id = p_org and y.gone_at is null and not (y.key = any (v_keys));
  if found then
    v_changed := true;
  end if;
  if v_changed then
    perform private.site_changed(p_org);
  end if;
  perform private.site_stage_sync(p_org);
  perform private.site_attention(p_org);
  return case when v_changed then 'changed' else 'same' end;
end
$$;
