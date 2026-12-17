-- A partner or a lawyer says whether they appear on the firm's site, and with what (parity MK-058): the name with their
-- registrations at the bar always, the photo only if they say so, the areas they choose, kept with the text they read;
-- saying no ends it at once (the next publication leaves them out). Their own word alone, at aal2, never in a support
-- visit.
create or replace function api.site_member_save(p_appear boolean, p_title text, p_show_photo boolean,
                                                p_area_ids uuid[], p_text text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_person();
  m site.site_members;
  v_title text := nullif(regexp_replace(btrim(coalesce(p_title, '')), '\s+', ' ', 'g'), '');
  v_areas uuid[];
  v_shown boolean;
begin
  if not exists (select 1 from core.memberships ms where ms.org_id = firm and ms.user_id = auth.uid()
                 and ms.firm_function in ('socio', 'advogado')) then
    raise exception 'not_lawyer' using errcode = '42501';
  end if;
  select * into m from site.site_members x where x.org_id = firm and x.user_id = auth.uid() for update;
  v_shown := m.agreed_at is not null and m.withdrawn_at is null;
  if not coalesce(p_appear, false) then
    insert into site.site_members (org_id, user_id, withdrawn_at) values (firm, auth.uid(), now())
    on conflict (org_id, user_id) do update set withdrawn_at = coalesce(site.site_members.withdrawn_at, now()),
      updated_at = now();
    if v_shown then
      perform private.site_changed(firm);
      perform private.site_map_soon(firm);
    end if;
    perform private.record_audit('site.member_withdrew', firm, 'person', auth.uid()::text,
      jsonb_build_object('was_shown', v_shown));
    perform private.site_attention(firm);
    return;
  end if;
  if v_title is null or char_length(v_title) not between 2 and 40 or v_title ~ '[[:cntrl:]]' then
    raise exception 'title_invalid' using errcode = '22023';
  end if;
  if char_length(coalesce(p_text, '')) not between 40 and 2000 then
    raise exception 'text_invalid' using errcode = '22023';
  end if;
  select coalesce(array_agg(a.id order by a.name), '{}') into v_areas from core.firm_areas a
  where a.org_id = firm and a.removed_at is null and a.id = any (coalesce(p_area_ids, '{}'));
  insert into site.site_members (org_id, user_id, title, show_photo, area_ids, agreed_text, agreed_at, withdrawn_at)
  values (firm, auth.uid(), v_title, coalesce(p_show_photo, false), v_areas, p_text, now(), null)
  on conflict (org_id, user_id) do update
  set title = excluded.title, show_photo = excluded.show_photo, area_ids = excluded.area_ids,
      agreed_text = excluded.agreed_text, agreed_at = excluded.agreed_at, withdrawn_at = null, updated_at = now();
  perform private.site_changed(firm);
  perform private.site_map_soon(firm);
  perform private.record_audit('site.member_agreed', firm, 'person', auth.uid()::text,
    jsonb_build_object('photo', coalesce(p_show_photo, false), 'areas', cardinality(v_areas)));
  perform private.site_attention(firm);
end
$$;
