-- The board of the Conteúdo for a person of the firm (parity MK-039, MK-045 to MK-047): the settings (null before the
-- first save), what the person may do (set it up: who decides; approve: a lawyer who may; act: anyone, never in a
-- support visit), the firm's areas with the module each comes from, the lawyers who may approve, the pieces (of the
-- area chosen, or of the firm's own areas by default: a piece of a module's area only once that area is chosen; the
-- published ones of the last 30 days), each with the fingerprint a lawyer approves, the name and the OAB of who
-- approved, and its art (the latest version not replaced: what was asked, its files, what did not fit); the firm's
-- brand as the Artes draw it (its colour, the theme chosen, its logo, its name, and whether this person chooses the
-- theme: who manages the firm's account); what OneJur did this week (its ledger, and the readings' counts); and
-- whether the last reading of an area failed. For a piece a person asks for (MK-082): the days from today on that hold
-- a piece in any area, the areas the Conteúdo reads, and on a piece asked for, the words asked, the format chosen, who
-- asked and when. Null for whoever is not of the firm.
create or replace function api.content_board(p_area uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.funnel_reader();
  s mkt.settings;
  v_week timestamptz;
  -- Never null: a connection that no visit touched has no app.visit at all.
  v_visit boolean := current_setting('app.visit', true) is not distinct from 'on';
  v_role core.firm_role := private.firm_role();
begin
  if firm is null then
    return null;
  end if;
  v_week := private.brasilia_start(date_trunc('week', private.brasilia_today())::date);
  select * into s from mkt.settings x where x.org_id = firm;
  return jsonb_build_object(
    'settings', case when s.org_id is null then null else jsonb_build_object(
      'since', s.content_since, 'off_at', s.content_off_at, 'instagram', s.instagram, 'linkedin', s.linkedin,
      'youtube', s.youtube, 'per_week', s.per_week, 'approvers', s.approvers, 'approver_ids', to_jsonb(s.approver_ids),
      'area_ids', to_jsonb(s.area_ids)) end,
    'may', jsonb_build_object(
      'settings', private.decides() and not v_visit,
      'approve', private.content_may_approve(firm, auth.uid()) and not v_visit,
      'act', not v_visit),
    'area', p_area,
    'brand', jsonb_build_object(
      'color', (select b.color from core.firm_brands b where b.org_id = firm),
      'theme', s.art_theme,
      'logo_file_id', (select f.id from core.firm_brands b
                       join docs.files f on f.id = b.logo_file_id and f.org_id = b.org_id and f.state = 'stored'
                       where b.org_id = firm),
      'firm_name', (select f.name from core.firms f where f.id = firm),
      'may_theme', v_role is not null and v_role in ('owner', 'admin') and not v_visit),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'own', l.module_key is null)
                                        order by l.module_key is not null, lower(a.name), a.id)
                       from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
                       where a.org_id = firm and a.removed_at is null), '[]'::jsonb),
    'request_areas', coalesce((select jsonb_agg(jsonb_build_object('id', c.area_id, 'name', c.name,
                                                                  'own', c.module_key is null)
                                                order by c.module_key is not null, lower(c.name), c.area_id)
                               from private.content_areas(firm) c), '[]'::jsonb),
    'taken', coalesce((select jsonb_agg(distinct p.planned_on order by p.planned_on) from mkt.content_pieces p
                       where p.org_id = firm and p.planned_on >= private.brasilia_today() and p.status <> 'fora'),
                      '[]'::jsonb),
    'lawyers', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', coalesce(pr.display_name, ''),
               'oab', (select b.uf || ' ' || b.number from core.bar_registrations b where b.user_id = m.user_id
                       order by b.kind = 'principal' desc, b.created_at limit 1))
             order by lower(coalesce(pr.display_name, '')), m.user_id)
      from core.memberships m join core.profiles pr on pr.id = m.user_id
      where m.org_id = firm and m.firm_function in ('socio', 'advogado')
        and exists (select 1 from core.bar_registrations b where b.user_id = m.user_id)), '[]'::jsonb),
    'pieces', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'status', p.status, 'origin', p.origin, 'title', p.title, 'area_id', p.area_id,
               'area_name', a.name, 'asked', p.asked, 'asked_from', p.asked_from, 'asked_to', p.asked_to,
               'examples', p.examples, 'network', p.network, 'format', p.format, 'ratio', p.ratio,
               'planned_on', p.planned_on, 'hook', p.hook, 'hook_type', p.hook_type, 'caption', p.caption,
               'slides', p.slides, 'written_at', p.written_at, 'work', p.work,
               'work_failed', p.work_failed_at is not null, 'change_note', p.change_note, 'check', p.check_result,
               'art_state', p.art_state, 'art_rounds', p.art_rounds, 'approved_art_version', p.approved_art_version,
               'art', (select jsonb_build_object(
                         'version', x.version, 'state', x.state, 'format', x.format, 'ratio', x.ratio,
                         'slides', x.slides, 'color', x.color, 'theme_choice', x.theme_choice, 'theme', x.theme,
                         'firm_name', x.firm_name, 'logo_file_id', x.logo_file_id,
                         'files', coalesce((select jsonb_agg(jsonb_build_object('slide', f.slide, 'file_id', f.file_id,
                                                     'width', f.width, 'height', f.height, 'bytes', f.bytes)
                                                   order by f.slide)
                                            from mkt.content_art_files f where f.art_id = x.id), '[]'::jsonb),
                         'pdf_file_id', x.pdf_file_id, 'zip_file_id', x.zip_file_id, 'over', x.slides_over,
                         'problem', x.problem, 'asked_at', x.asked_at, 'drawn_at', x.drawn_at)
                       from mkt.content_arts x where x.piece_id = p.id and x.state <> 'substituida'
                       order by x.version desc limit 1),
               'approved_by_name', ap.display_name,
               'approved_oab', (select b.uf || ' ' || b.number from core.bar_registrations b
                                where b.user_id = p.approved_by
                                order by b.kind = 'principal' desc, b.created_at limit 1),
               'approved_at', p.approved_at, 'published_link', p.published_link, 'published_at', p.published_at,
               'request', p.request, 'format_asked', p.format_asked, 'requested_by_name', rq.display_name,
               'requested_at', case when p.request is not null then p.created_at end,
               'hash', private.content_hash(p.hook, p.caption, p.slides), 'updated_at', p.updated_at)
             order by p.planned_on nulls last, p.asked desc, p.created_at, p.id)
      from mkt.content_pieces p
      left join core.firm_areas a on a.id = p.area_id
      left join ref.law_areas l on l.key = a.law_area
      left join core.profiles ap on ap.id = p.approved_by
      left join core.profiles rq on rq.id = p.requested_by
      where p.org_id = firm and p.status <> 'fora'
        and (p.status <> 'publicado' or p.published_at >= now() - interval '30 days')
        and case when p_area is null then l.module_key is null else p.area_id = p_area end), '[]'::jsonb),
    'did', jsonb_build_object(
      'conversations', coalesce((select sum(r.conversations) from mkt.asked_topics r
                                 where r.org_id = firm and r.read_at >= v_week), 0),
      'areas', (select count(distinct r.area_id) from mkt.asked_topics r
                where r.org_id = firm and r.read_at >= v_week),
      'topics', coalesce((select sum(r.topics) from mkt.asked_topics r
                          where r.org_id = firm and r.read_at >= v_week and r.state = 'done'), 0),
      'written', (select count(*) from ops.work_ledger w
                  where w.org_id = firm and w.kind = 'mkt.pauta_written' and w.at >= v_week and w.undone_at is null),
      'shortened', (select count(*) from ops.work_ledger w
                    where w.org_id = firm and w.kind = 'mkt.pauta_shortened' and w.at >= v_week and w.undone_at is null),
      'drawn', (select count(*) from ops.work_ledger w
                where w.org_id = firm and w.kind = 'mkt.art_drawn' and w.at >= v_week and w.undone_at is null),
      'checked', (select count(*) from ops.work_ledger w
                  where w.org_id = firm and w.kind in ('mkt.pauta_written', 'mkt.pauta_shortened')
                    and w.at >= v_week and w.undone_at is null),
      'swapped', coalesce((select sum(jsonb_array_length(coalesce(p.check_result -> 'swapped', '[]'::jsonb)))
                           from mkt.content_pieces p where p.org_id = firm and p.checked_at >= v_week), 0)),
    'reading', (select jsonb_build_object('state', r.state, 'period_to', r.period_to, 'area_name', a.name)
                from mkt.asked_topics r join core.firm_areas a on a.id = r.area_id
                where r.org_id = firm
                order by r.period_to desc, (r.state = 'failed') desc, r.id
                limit 1)
  );
end
$$;
