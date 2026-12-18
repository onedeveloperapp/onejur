-- What a case has of the court (parity TB-032, TB-046, TB-049, TB-057): its publications, newest first; its deadlines,
-- its hearings (with who of the team or of the firm's list may go) and its sessions of judgment; open deadlines by
-- their day, with the lawsuits in court a deadline may be written for and the acts it may be of. Null for a case the reader cannot see.
-- Since the review of 2026-12-17: the newest filing of each package with the batch it went in, so the card says whose
-- turn it is and asks the court's code or the first filing's confirmation in place (caso-7); and why a notice of a
-- hearing owed to the client cannot reach them (caso-15).
create or replace function api.case_court(p_case uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.court_reader();
begin
  if firm is null or not exists (select 1 from cases.cases c where c.id = p_case and c.org_id = firm) then
    return null;
  end if;
  return jsonb_build_object(
    'today', private.brasilia_today(),
    -- The lawyer's filing terms in force, folded beside the risk where the reader turns an automated way on here.
    'filing_terms', private.filing_terms()->'lawyer',
    'closed_by_platform', (select c.closed_by_platform_at from cases.cases c where c.id = p_case and c.stage = 'closed'),
    'lawsuits', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'cnj', l.cnj, 'court', l.court, 'kind', l.kind)
                                           order by l.created_at)
                          from lawsuits.lawsuits l where l.org_id = firm and l.case_id = p_case and l.cnj is not null),
                         '[]'::jsonb),
    'filing', coalesce((select jsonb_agg(jsonb_build_object(
        'lawsuit_id', l.id, 'court', l.court, 'kind', l.kind, 'status', l.status, 'cnj', l.cnj, 'filed_on', l.filed_on,
        'history', jsonb_build_object('state', l.history_state, 'read_at', l.history_read_at, 'count', l.history_count),
        -- What its judgment is worth now (TB-067) and the ways after its latest decision (TB-068).
        'amount', (select jsonb_build_object('total', a.total_cents, 'deposited', a.deposited_cents, 'short', a.short_cents,
                                             'fine', a.fine_cents, 'step', a.step, 'until', a.until,
                                             'missing', cardinality(a.missing))
                   from lawsuits.amounts a where a.lawsuit_id = l.id),
        'paths', (select jsonb_build_object('id', j.id, 'stage', j.stage, 'options', j.options,
                                            'recommended', j.recommended, 'decided', j.decided_option,
                                            'decided_at', j.decided_at)
                  from lawsuits.judgment_paths j where j.lawsuit_id = l.id order by j.created_at desc limit 1),
        -- What the court shows of it (TB-061): the last reading, the unseen movements and the latest ones.
        'course', (select jsonb_build_object('last_ok_at', r.last_ok_at, 'failure', r.failure, 'secret', r.secret,
                                             'found', r.found, 'status', r.status, 'asked', r.asked_by is not null,
                                             'unseen', (select count(*) from lawsuits.movements m
                                                        where m.lawsuit_id = l.id and m.seen_at is null),
                                             'movements', coalesce((select jsonb_agg(jsonb_build_object(
                                                 'id', m.id, 'at', m.at, 'title', m.title, 'detail', m.detail,
                                                 'seen', m.seen_at is not null) order by m.at desc)
                                               from (select * from lawsuits.movements x where x.lawsuit_id = l.id
                                                     order by x.at desc limit 8) m), '[]'::jsonb))
                   from lawsuits.course_reads r where r.lawsuit_id = l.id),
        'confirmed', l.confirmed_at is not null,
        -- The reader's way in this lawsuit's system, whether they sign it, and what the system and the firm offer
        -- (TB-085: the choice and the filing answered on the case's own card).
        'mine', exists (select 1 from lawsuits.lawyers w where w.lawsuit_id = l.id and w.user_id = auth.uid()),
        'system_key', coalesce((select k.system from filing.packages k where k.lawsuit_id = l.id and k.status <> 'cancelled'),
                               l.system),
        'my_way', private.filing_way_of(auth.uid(), firm, private.filing_system_key(l.court,
                    coalesce((select k.system from filing.packages k where k.lawsuit_id = l.id and k.status <> 'cancelled'),
                             l.system, 'outro'))),
        'screen_ways', coalesce((select to_jsonb(s.ways) from ref.screen_systems s where s.court = l.court
                                 and s.system = coalesce((select k.system from filing.packages k
                                                          where k.lawsuit_id = l.id and k.status <> 'cancelled'), l.system)),
                                '[]'::jsonb),
        -- A screen OneJur registered by itself, its ways waiting for the court's rules to be read (2026-12-18).
        'screen_reading', exists (select 1 from ref.screen_systems s where s.court = l.court and s.found_at is not null
                                  and s.system = coalesce((select k.system from filing.packages k
                                                           where k.lawsuit_id = l.id and k.status <> 'cancelled'), l.system)),
        'firm_ways', coalesce((select to_jsonb(f.ways) from filing.firm_settings f where f.org_id = firm),
                              '["hand"]'::jsonb),
        'piece_issued', exists (select 1 from lawsuits.pieces p where p.lawsuit_id = l.id and p.status = 'issued'),
        'package', (select jsonb_build_object('id', k.id, 'status', k.status, 'system', k.system, 'holds', to_jsonb(k.holds),
                                              'checked', k.hold_rule is not null, 'failure', k.failure,
                                              'problems', k.problems, 'built_at', k.built_at,
                                              'requested_alone', k.requested_alone,
                                              -- The files to sign wait for a lawyer to ask OneJur (TB-113), and
                                              -- whether the reader can ask it now.
                                              'sign_waits', k.status = 'built' and private.package_needs_signing(k.id)
                                                            and not private.package_sign_allowed(k.id),
                                              -- The contact the court's screen asks, asked of the client and not
                                              -- answered yet (TB-081).
                                              'contact_asked', exists (select 1 from cases.answers a
                                                                       where a.case_id = k.case_id
                                                                         and a.person_id is not null
                                                                         and a.answer is null),
                                              'sign_asked', k.sign_asked_at is not null
                                                            and k.sign_asked_at >= coalesce(k.built_at, k.sign_asked_at),
                                              'i_sign', exists (
                                                select 1 from lawsuits.lawyers w
                                                join core.connections c on c.org_id = k.org_id and c.owner_id = w.user_id
                                                  and c.custody = 'cloud_signature' and c.status = 'connected'
                                                  and (c.expires_at is null or c.expires_at > now() + interval '5 minutes')
                                                where w.lawsuit_id = k.lawsuit_id and w.user_id = auth.uid()),
                                              'items', coalesce((select jsonb_agg(jsonb_build_object(
                                                  'position', i.position, 'name', i.name, 'label', i.label,
                                                  'kind', i.kind, 'bytes', i.bytes, 'file_id', i.file_id, 'signed', i.signed_file_id is not null)
                                                  order by i.position)
                                                from filing.package_items i where i.package_id = k.id), '[]'::jsonb))
                    from filing.packages k where k.lawsuit_id = l.id and k.status <> 'cancelled'),
        'facts', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'result', f.result,
                                              'cents', f.cents, 'release', f.release, 'words', f.words,
                                              -- What the judgment decided of each claim, with its shares (TB-065,
                                              -- TB-A17).
                                              'per_claimant', f.per_claimant, 'claims', f.claims,
                                              'status', f.status, 'by_platform', f.by_platform,
                                              'corrected_reason', f.corrected_reason, 'at', f.created_at)
                                            order by f.created_at)
                           from lawsuits.facts f where f.lawsuit_id = l.id), '[]'::jsonb),
        'receipt', (select jsonb_build_object('number', r.number, 'filed_on', r.filed_on, 'file_id', r.file_id,
                                              'before', r.before_platform)
                    from filing.receipts r where r.lawsuit_id = l.id),
        'sending', (select jsonb_build_object('id', s.id, 'state', s.state, 'channel', s.channel, 'at', s.updated_at,
                                              'held', s.held_at is not null and s.confirmed_at is null,
                                              'summary_file', s.summary_file_id,
                                              'batch', b.id, 'batch_status', b.status, 'turn', b.turn,
                                              'waiting_for', b.waiting_for, 'code_kind', b.code_kind,
                                              'stopped_reason', b.stopped_reason,
                                              'lawyer', (select p.display_name from core.profiles p where p.id = b.user_id),
                                              'mine', coalesce(b.user_id, s.created_by) = auth.uid())
                    from filing.packages k
                    join filing.submissions s on s.package_id = k.id
                    left join filing.batches b on b.id = s.batch_id
                    where k.lawsuit_id = l.id and k.status <> 'cancelled'
                    order by s.created_at desc limit 1))
        order by l.created_at)
      from lawsuits.lawsuits l where l.org_id = firm and l.case_id = p_case), '[]'::jsonb),
    'publications', coalesce((select jsonb_agg(private.publication_row(p) order by p.available_on desc, p.captured_at desc)
                              from (select x.* from lawsuits.publications x where x.org_id = firm and x.case_id = p_case
                                    order by x.available_on desc limit 50) p), '[]'::jsonb),
    'deadlines', coalesce((select jsonb_agg(private.deadline_row(d)
                                            order by d.status in ('done', 'cancelled'),
                                                     coalesce(d.confirmed_on, d.due_on) nulls last)
                           from lawsuits.deadlines d where d.org_id = firm and d.case_id = p_case
                             and d.status <> 'cancelled'), '[]'::jsonb),
    'hearings', coalesce((select jsonb_agg(jsonb_build_object(
        'id', h.id, 'lawsuit_id', h.lawsuit_id, 'kind', h.kind, 'starts_at', h.starts_at, 'zone', h.zone,
        'day', to_char(h.starts_at at time zone h.zone, 'YYYY-MM-DD'), 'time', to_char(h.starts_at at time zone h.zone, 'HH24:MI'),
        'mode', h.mode, 'place', h.place, 'link', h.link, 'origin', h.origin, 'status', h.status,
        'past', h.starts_at < now(), 'attendee_alone', h.attendee_alone,
        'attendee', coalesce((select p.display_name from core.profiles p where p.id = h.attendee_user),
                             (select c.name from lawsuits.hearing_contacts c where c.id = h.attendee_contact)),
        'attendee_user', h.attendee_user, 'attendee_contact', h.attendee_contact,
        'result', h.result, 'result_note', h.result_note, 'settlement_cents', h.settlement_cents,
        'settlement_due_on', h.settlement_due_on, 'cancel_reason', h.cancel_reason,
        -- Why a notice of it owed to the client now cannot reach them (no_phone, stopped, no_number,
        -- template_missing, risk_not_accepted), or null.
        'unnotified', (select private.notice_blocker(firm, x.wa_id) from private.notice_candidates(p_case) x
                       where x.kind in ('notice.hearing', 'notice.hearing_soon') and x.due_at <= now()
                         and split_part(x.occurrence, ':', 1) = h.id::text
                         and private.notice_blocker(firm, x.wa_id) is not null
                       limit 1),
        -- The guide OneJur wrote for who goes (TB-051), for this day and hour.
        'brief', (select jsonb_build_object('state', b.state, 'output', b.output, 'written_at', b.written_at)
                  from lawsuits.hearing_briefs b where b.hearing_id = h.id and b.for_starts_at = h.starts_at))
        order by h.status <> 'scheduled', h.starts_at)
      from lawsuits.hearings h where h.org_id = firm and h.case_id = p_case), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', s.id, 'body', s.body, 'session_kind', s.session_kind, 'session_on', s.session_on,
        'session_hour', s.session_hour, 'pauta_on', s.pauta_on, 'limit_on', s.limit_on, 'limit_hour', s.limit_hour,
        'limit_basis', s.limit_rule ->> 'basis', 'limit_failure', s.limit_failure, 'oral', s.oral, 'origin', s.origin)
        order by s.session_on)
      from lawsuits.judgment_sessions s where s.org_id = firm and s.case_id = p_case and s.status = 'scheduled'),
      '[]'::jsonb),
    'team', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', p.display_name)
                                       order by p.display_name)
                      from core.memberships m join core.profiles p on p.id = m.user_id
                      where m.org_id = firm and m.firm_function in ('socio', 'advogado')), '[]'::jsonb),
    'contacts', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name)
                          from lawsuits.hearing_contacts c where c.org_id = firm), '[]'::jsonb),
    'acts', coalesce((select jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name, 'days', a.days,
                                                          'counting', a.counting, 'kinds', to_jsonb(a.proceeding_kinds))
                                       order by a.position)
                      from ref.deadline_acts a where a.active), '[]'::jsonb),
    'can_triage', current_setting('app.visit', true) is distinct from 'on',
    'can_confirm', private.firm_function() in ('socio', 'controladoria')
                   and current_setting('app.visit', true) is distinct from 'on');
end
$$;
