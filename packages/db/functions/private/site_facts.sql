-- The facts of the firm's site (parity MK-056, MK-058, MK-060), all of them already the firm's to show: its name,
-- address, contacts and registration at the bar, its brand (the colour and the logo, with its file), its WhatsApp and
-- attendant (never a simulated number: a published site never carries one), its areas in use but the pages a person
-- took out, who of the team said yes to appear and has not said no since (with what they agreed to show: the photo's
-- file only if they said so), the open vacancies with their public link's token, the approved articles whose lawyer
-- still appears, and where the site lives. For the worker (the map, the words, the build) and, through api.site_facts,
-- the firm's people (the preview). Null for a firm that does not exist.
create or replace function private.site_facts(p_org uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'firm', jsonb_build_object(
      'name', f.name,
      'city', p.city,
      'state', p.uf,
      'address', nullif(concat_ws(', ', nullif(btrim(concat_ws(', ', p.street, p.number)), ''), p.complement,
                                  p.district, p.city, p.uf), ''),
      'postal_code', p.postal_code,
      'phone', p.phone,
      'email', p.email,
      'registration', case when p.society_uf is not null then 'OAB/' || p.society_uf || ' ' || p.society_number end,
      'cnpj', p.cnpj),
    'brand', (select jsonb_build_object(
                'color', b.color,
                'logo', (select jsonb_build_object('file_id', d.id, 'path', d.path, 'mime', d.mime,
                                                   'width', d.width, 'height', d.height)
                         from docs.files d
                         where d.id = b.logo_file_id and d.org_id = p_org and d.state = 'stored'
                           and d.deleted_at is null))
              from core.firm_brands b where b.org_id = p_org),
    'whatsapp', jsonb_build_object(
      'number', (select n.display_phone from msg.numbers n
                 where n.org_id = p_org and n.state = 'active' and n.provider <> 'simulator'),
      'attendant', (select st.attendant_name from msg.settings st where st.org_id = p_org)),
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by a.created_at, a.name)
      from core.firm_areas a
      where a.org_id = p_org and a.removed_at is null
        and not exists (select 1 from site.site_pages sp
                        where sp.org_id = p_org and sp.role = 'area' and sp.ref = a.id and sp.hidden_at is not null)
    ), '[]'::jsonb),
    'team', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.user_id,
        'name', pr.display_name,
        'title', m.title,
        'registrations', coalesce((
          select jsonb_agg('OAB/' || r.uf || ' ' || r.number order by (r.kind = 'principal') desc, r.uf)
          from core.bar_registrations r where r.user_id = m.user_id), '[]'::jsonb),
        'areas', coalesce((
          select jsonb_agg(a.name order by a.name) from core.firm_areas a
          where a.org_id = p_org and a.removed_at is null and a.id = any (m.area_ids)), '[]'::jsonb),
        'photo', case when m.show_photo then (
          select jsonb_build_object('file_id', d.id, 'path', d.path, 'mime', d.mime)
          from docs.files d
          where d.id = ms.photo_file_id and d.org_id = p_org and d.state = 'stored' and d.deleted_at is null) end
      ) order by (ms.firm_function = 'socio') desc, pr.display_name)
      from site.site_members m
      join core.memberships ms on ms.org_id = m.org_id and ms.user_id = m.user_id
      join core.profiles pr on pr.id = m.user_id
      where m.org_id = p_org and m.agreed_at is not null and m.withdrawn_at is null
        and nullif(btrim(pr.display_name), '') is not null
    ), '[]'::jsonb),
    'vacancies', coalesce((
      select jsonb_agg(jsonb_build_object('id', v.id, 'title', v.title, 'about', v.about,
                                          'posted', (v.opened_at at time zone 'America/Sao_Paulo')::date,
                                          'token', l.token) order by v.opened_at desc)
      from work.vacancies v
      join core.access_links l on l.id = v.link_id and l.revoked_at is null and l.token is not null
      where v.org_id = p_org and v.status = 'open'
    ), '[]'::jsonb),
    'articles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', x.id, 'slug', x.slug, 'title', x.title, 'description', x.description, 'area_id', x.area_id,
        'author', jsonb_build_object(
          'name', pr.display_name,
          'registration', (select 'OAB/' || r.uf || ' ' || r.number from core.bar_registrations r
                           where r.user_id = x.author_id order by (r.kind = 'principal') desc, r.uf limit 1)),
        'published', (x.approved_at at time zone 'America/Sao_Paulo')::date,
        'updated', (greatest(x.approved_at, x.written_at) at time zone 'America/Sao_Paulo')::date,
        'answer', x.answer, 'sections', x.sections, 'sources', x.sources
      ) order by x.approved_at desc)
      from site.site_articles x join core.profiles pr on pr.id = x.author_id
      where x.org_id = p_org and x.state = 'approved' and private.site_author_ok(p_org, x.author_id)
    ), '[]'::jsonb),
    'site', (select jsonb_build_object(
               'subdomain', s.subdomain, 'platform_host', private.site_platform_host(),
               'custom_host', (select d.host from site.site_domains d
                               where d.org_id = p_org and d.removed_at is null and d.state = 'live'),
               'published_version', s.published_version, 'note', s.note)
             from site.sites s where s.org_id = p_org))
  from core.firms f
  left join core.firm_profile p on p.org_id = f.id
  where f.id = p_org
$$;
