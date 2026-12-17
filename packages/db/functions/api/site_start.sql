-- "Montar o site" (parity MK-056): who publishes asks OneJur to build the firm's site, with what it should say that
-- OneJur does not know (p_note) and the address of the site the firm already has, when it gave or confirmed one
-- (p_current_url, p_current_from: the firm's record, the team's e-mail, or typed). The site is made at the first ask
-- with its label on the platform's domain; asked again, every page OneJur writes is written again with what was said
-- now (a person's title stays). The map follows (site.map_sync), each partner and lawyer is asked once on their bell
-- whether they appear, and the site the firm already has is read (site.diagnose). Returns the label.
create or replace function api.site_start(p_note text, p_current_url text default null,
                                          p_current_from text default null) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.site_publisher();
  s site.sites;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_url text := nullif(lower(btrim(coalesce(p_current_url, ''))), '');
  v_again boolean;
  u record;
begin
  if v_note is not null and (char_length(v_note) > 1000 or v_note ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]') then
    raise exception 'note_invalid' using errcode = '22023';
  end if;
  if v_url is not null and v_url !~ '^https?://' then
    v_url := 'https://' || v_url;
  end if;
  if v_url is not null and (char_length(v_url) > 300
                            or v_url !~ '^https?://[a-z0-9.-]+\.[a-z]{2,}(/[^[:space:]]*)?$') then
    raise exception 'url_invalid' using errcode = '22023';
  end if;
  if v_url is not null and coalesce(p_current_from, 'person') not in ('profile', 'email', 'person') then
    raise exception 'url_invalid' using errcode = '22023';
  end if;
  s := private.site_open(firm);
  v_again := s.build_asked_at is not null;
  update site.sites
  set note = v_note,
      current_url = coalesce(v_url, current_url),
      current_from = case when v_url is not null then coalesce(p_current_from, 'person') else current_from end,
      build_asked_at = now(), build_asked_by = auth.uid(),
      stage = case when stage = 'first' then 'writing' else stage end,
      week_at = coalesce(week_at, now() + interval '7 days'), updated_at = now()
  where org_id = firm
  returning * into s;
  if v_again then
    update site.site_pages
    set content_state = 'waiting', asked_at = now(), updated_at = now()
    where org_id = firm and gone_at is null and hidden_at is null and role <> 'privacidade';
    perform private.enqueue('site.page_write', p.id::text, firm)
    from site.site_pages p
    where p.org_id = firm and p.gone_at is null and p.hidden_at is null and p.role <> 'privacidade';
    perform private.site_changed(firm);
  end if;
  -- Each partner and lawyer, asked once on their bell; the ones who join later find the line on their home.
  for u in
    select ms.user_id from core.memberships ms
    left join site.site_members m on m.org_id = ms.org_id and m.user_id = ms.user_id
    where ms.org_id = firm and ms.firm_function in ('socio', 'advogado')
      and m.asked_at is null and m.agreed_at is null and m.withdrawn_at is null
  loop
    insert into site.site_members (org_id, user_id, asked_at) values (firm, u.user_id, now())
    on conflict (org_id, user_id) do update set asked_at = now(), updated_at = now();
    perform private.notify(u.user_id, firm, 'site', 'marketing.bell_site_member', 'site.member:' || u.user_id::text,
      '{}'::jsonb, '/settings/atuacao#site');
  end loop;
  if s.current_url is not null then
    insert into site.site_diagnoses (org_id, url, of_site, asked_by)
    values (firm, s.current_url, 'current', auth.uid())
    on conflict do nothing;
    perform private.enqueue('site.diagnose', firm::text, firm);
  end if;
  perform private.enqueue('site.weekly', firm::text, firm, '{}'::jsonb, s.week_at);
  perform private.record_audit('site.build_asked', firm, 'site', firm::text,
    jsonb_build_object('subdomain', s.subdomain, 'again', v_again, 'note', v_note is not null,
                       'current_url', v_url is not null, 'current_from', s.current_from));
  perform private.enqueue('site.map_sync', firm::text, firm);
  perform private.site_stage_sync(firm);
  perform private.site_attention(firm);
  return s.subdomain;
end
$$;
