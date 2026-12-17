-- The Site of the firm for a person of the firm (parity MK-055 to MK-064), in one read: where the site stands (null
-- before the first ask), what this person may do (publish: who manages the firm's account or a partner, at aal2, never
-- in a support visit; sign: a lawyer who agreed to appear), the platform's domain (null until the operator gives it),
-- what OneJur proposes as the site the firm already has (the firm's record, the team's e-mail domains), the pages of
-- the map with their words and what the OAB's rule found, who of the partners and lawyers appears and who has not
-- answered, the articles with their fingerprint, the subjects the attendance asked, the firm's own domain, the latest
-- readings of each site, what OneJur builds the site from (the brand, the areas, the contacts, the WhatsApp), and the
-- site's reach this month (its contacts in the Funil, its open vacancies).
create or replace function api.site_board() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_reader();
  s site.sites;
  v_visit boolean := current_setting('app.visit', true) is not distinct from 'on';
  v_month timestamptz := private.brasilia_start(date_trunc('month', private.brasilia_today())::date);
begin
  if firm is null then
    return null;
  end if;
  select * into s from site.sites x where x.org_id = firm;
  return jsonb_build_object(
    'site', case when s.org_id is null then null else jsonb_build_object(
      'stage', s.stage, 'subdomain', s.subdomain, 'note', s.note, 'current_url', s.current_url,
      'current_from', s.current_from, 'build_asked_at', s.build_asked_at,
      'publish_asked_version', s.publish_asked_version, 'published_version', s.published_version,
      'published_at', s.published_at, 'synced_version', s.synced_version, 'synced_at', s.synced_at,
      'changed_at', s.changed_at, 'taken_down_at', s.taken_down_at) end,
    'may', jsonb_build_object(
      'publish', not v_visit and private.aal_ok() and (private.firm_role() in ('owner', 'admin') or private.decides()),
      'sign', not v_visit and private.site_author_ok(firm, auth.uid())),
    'me', auth.uid(),
    'platform_host', private.site_platform_host(),
    'proposal', jsonb_build_object(
      'profile', (select p.site_url from core.firm_profile p where p.org_id = firm),
      'email_domains', coalesce((
        select jsonb_agg(distinct lower(split_part(u.email, '@', 2)))
        from core.memberships ms join auth.users u on u.id = ms.user_id
        where ms.org_id = firm and u.email like '%@%'), '[]'::jsonb)),
    'pages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'key', p.key, 'role', p.role, 'ref', p.ref, 'path', p.path, 'title', p.title,
               'description', p.description, 'head_by', p.head_by, 'hidden', p.hidden_at is not null,
               'content', p.content, 'state', p.content_state, 'findings', p.findings, 'written_at', p.written_at,
               'rewrite_block', p.rewrite_block, 'rewrite_request', p.rewrite_request, 'rewrite_at', p.rewrite_at,
               'area_name', (select a.name from core.firm_areas a where a.id = p.ref and p.role = 'area'))
             order by array_position(array['inicio', 'area', 'equipe', 'contato', 'vagas', 'artigos', 'privacidade'],
                                     p.role), p.path)
      from site.site_pages p where p.org_id = firm and p.gone_at is null), '[]'::jsonb),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', ms.user_id, 'name', coalesce(pr.display_name, ''), 'function', ms.firm_function,
               'oab', (select b.uf || ' ' || b.number from core.bar_registrations b where b.user_id = ms.user_id
                       order by b.kind = 'principal' desc, b.created_at limit 1),
               'answer', case when m.agreed_at is not null and m.withdrawn_at is null then 'yes'
                              when m.withdrawn_at is not null then 'no' else 'none' end,
               'title', m.title, 'show_photo', coalesce(m.show_photo, false), 'asked_at', m.asked_at)
             order by (ms.firm_function = 'socio') desc, lower(coalesce(pr.display_name, '')), ms.user_id)
      from core.memberships ms
      join core.profiles pr on pr.id = ms.user_id
      left join site.site_members m on m.org_id = ms.org_id and m.user_id = ms.user_id
      where ms.org_id = firm and ms.firm_function in ('socio', 'advogado')), '[]'::jsonb),
    'articles', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'state', a.state, 'area_id', a.area_id,
               'area_name', (select x.name from core.firm_areas x where x.id = a.area_id),
               'question', a.question, 'asked', a.asked, 'author_id', a.author_id,
               'author_name', (select pr.display_name from core.profiles pr where pr.id = a.author_id),
               'slug', a.slug, 'title', a.title, 'description', a.description, 'answer', a.answer,
               'sections', a.sections, 'sources', a.sources, 'findings', a.findings, 'return_note', a.return_note,
               'written_at', a.written_at, 'approved_at', a.approved_at, 'published_version', a.published_version,
               'hash', case when a.state = 'waiting' then private.site_article_hash(a.id) end)
             order by a.created_at desc, a.id)
      from site.site_articles a where a.org_id = firm and a.state <> 'withdrawn'), '[]'::jsonb),
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object('area_id', t.area_id, 'area_name', t.area_name, 'key', t.topic_key,
                                          'title', t.title, 'asked', t.asked, 'examples', t.examples,
                                          'read_to', t.read_to)
                       order by t.asked desc, t.title)
      from private.site_topics(firm) t), '[]'::jsonb),
    'domain', (select jsonb_build_object(
                 'id', d.id, 'host', d.host, 'state', d.state, 'dns_provider', d.dns_provider,
                 'mx_before', d.mx_before, 'mx_now', d.mx_now, 'seen', d.seen, 'problem', d.problem,
                 'checked_at', d.checked_at, 'next_check_at', d.next_check_at, 'pointing_at', d.pointing_at,
                 'live_at', d.live_at, 'created_at', d.created_at)
               from site.site_domains d where d.org_id = firm and d.removed_at is null),
    'diagnoses', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'url', x.url, 'of', x.of_site, 'state', x.state,
                                          'result', x.result, 'problem', x.problem, 'checked_at', x.checked_at,
                                          'created_at', x.created_at)
                       order by x.created_at desc)
      from (select distinct on (y.of_site, y.state = 'waiting') y.*
            from site.site_diagnoses y where y.org_id = firm
            order by y.of_site, y.state = 'waiting', y.created_at desc) x), '[]'::jsonb),
    'facts', (select jsonb_build_object(
                'logo', coalesce(jsonb_typeof(f #> '{brand,logo}') = 'object', false),
                'address', f #>> '{firm,address}' is not null, 'phone', f #>> '{firm,phone}' is not null,
                'email', f #>> '{firm,email}' is not null, 'registration', f #>> '{firm,registration}',
                'whatsapp', f #>> '{whatsapp,number}' is not null, 'attendant', f #>> '{whatsapp,attendant}',
                'areas', coalesce((select jsonb_agg(a ->> 'name') from jsonb_array_elements(f -> 'areas') a),
                                  '[]'::jsonb),
                'team', jsonb_array_length(f -> 'team'), 'vacancies', jsonb_array_length(f -> 'vacancies'))
              from private.site_facts(firm) f),
    'reach', jsonb_build_object(
      'contacts', (select count(*) from mkt.funnel_cards c
                   where c.org_id = firm and c.origin = 'site' and c.created_at >= v_month)::int,
      'vacancies', (select count(*) from work.vacancies v where v.org_id = firm and v.status = 'open')::int));
end
$$;
