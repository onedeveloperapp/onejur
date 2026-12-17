-- What the rule of the case reads of a case (docs/PLANO.md 4.2; packages/rules caso.ts, CaseFacts): ids, counts and
-- instants, never a person's words, with the revision they were read at. Null for a case that is gone. Since caso-v2:
-- whether OneJur writes the client's link on the firm's WhatsApp, or why not (caso-1 of the review); where the filing
-- of each lawsuit stands, from its package and its newest filing (caso-5); and what the lawsuits in court ask (caso-4).
-- Since caso-v3: the court's side of the way, the hearing held, the judgment and the payment published.
create or replace function worker.case_facts(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'rev', private.case_rev(c.id),
    'facts', jsonb_build_object(
      'stage', c.stage,
      'stage_since', c.stage_since,
      'opened_at', c.opened_at,
      'is_test', c.is_test,
      'authors', (select count(*) from cases.parties x where x.case_id = c.id and x.role = 'author'),
      'minors', (select count(*) from cases.parties x join core.people p on p.id = x.person_id
                 where x.case_id = c.id and x.role = 'author' and p.birth_date > (current_date - interval '18 years')),
      -- The newest link of the case: open while it lives and its days last, ended once ended or past them; and
      -- whether OneJur writes it on the firm's WhatsApp to a claimant who never had one (private.links_owed; parity
      -- AT-047), now or once the client writes, or why not.
      'link', coalesce((select jsonb_build_object(
                          'state', case when l.ended_at is null and l.expires_at > now() then 'open' else 'ended' end,
                          'made_at', l.made_at, 'sent_at', l.sent_at, 'opened_at', l.opened_at,
                          'expires_at', l.expires_at)
                        from cases.client_link_state l where l.case_id = c.id
                        order by (l.ended_at is null) desc, l.made_at desc limit 1),
                       jsonb_build_object('state', 'none'))
              || jsonb_build_object('by_one', case
                   when not exists (select 1 from msg.numbers n where n.org_id = c.org_id and n.state = 'active')
                     then 'no_whatsapp'
                   when (select m.mode from private.autonomy_mode(c.org_id, 'send_client_link') m) is distinct from 'auto'
                     then 'by_person'
                   when exists (select 1 from private.links_owed(c.id)) then 'sending'
                   when not exists (select 1 from private.notice_recipients(c.id) r where r.wa_id is not null)
                     then 'no_phone'
                   when not exists (select 1 from private.notice_recipients(c.id) r
                                    where r.wa_id is not null
                                      and not exists (select 1 from msg.stops s where s.org_id = c.org_id
                                                      and s.wa_id = r.wa_id))
                     then 'stopped'
                   when exists (select 1 from private.notice_recipients(c.id) r
                                join msg.numbers n on n.org_id = c.org_id and n.state = 'active'
                                join msg.conversations v on v.number_id = n.id and v.wa_id = r.wa_id
                                where v.holder = 'person' and v.last_inbound_at > now() - interval '24 hours')
                     then 'with_person'
                   else 'on_message' end),
      -- What the case asks of its client, counted by where it stands; a document that is not essential, still owed,
      -- is waited for dispensable_days from the client's first opening of the link, and then the case goes on.
      'needs', (select jsonb_build_object(
                  'total', count(*),
                  'essential_owed', count(*) filter (where n.essential and n.state in ('owed', 'refused', 'sending')),
                  'dispensable_owed', count(*) filter (where not n.essential and n.state in ('owed', 'refused', 'sending')),
                  'checking', count(*) filter (where n.state = 'checking'),
                  -- A need whose check failed is counted once, as failed, never also as left to decide.
                  'to_decide', count(*) filter (where n.state = 'to_decide' and not exists (
                                 select 1 from docs.case_documents d where d.id = n.document_id and d.state = 'failed')),
                  'failed', (select count(*) from docs.case_documents d where d.case_id = c.id and d.state = 'failed'),
                  'owed_since', min(n.state_since) filter (where n.state in ('owed', 'refused')),
                  'decide_since', min(n.state_since) filter (where n.state = 'to_decide'),
                  'dispensable_until', (select l.opened_at + make_interval(days => coalesce(((select private.knobs()) ->> 'dispensable_days')::int, 7))
                                        from cases.client_link_state l where l.case_id = c.id and l.opened_at is not null
                                        order by l.opened_at limit 1))
                from cases.needs n where n.case_id = c.id),
      -- The papers the client signs (parity CA-047), counted by where they stand; a cancelled one counts in none.
      'papers', (select jsonb_build_object(
                   'total', count(*) filter (where x.state <> 'cancelled'),
                   'issuing', count(*) filter (where x.state = 'issuing'),
                   'incomplete', count(*) filter (where x.state = 'incomplete'),
                   'failed', count(*) filter (where x.state = 'failed'),
                   'issued', count(*) filter (where x.state = 'issued'),
                   'held_since', min(x.state_since) filter (where x.state in ('incomplete', 'failed')),
                   -- The issued ones by their newest request to sign the version they are at (parity CA-049).
                   'to_send', count(*) filter (where x.state = 'issued' and e.state is null),
                   'sending', count(*) filter (where x.state = 'issued' and e.state = 'reserved'),
                   'signing', count(*) filter (where x.state = 'issued' and e.state = 'open'),
                   'signed', count(*) filter (where x.state = 'issued' and e.state = 'signed'),
                   'ended', count(*) filter (where x.state = 'issued' and e.state in ('refused', 'expired', 'cancelled')),
                   'stuck', count(*) filter (where x.state = 'issued' and e.state in ('uncertain', 'failed')),
                   'signing_since', min(e.state_since) filter (where x.state = 'issued' and e.state = 'open'),
                   'ended_since', min(e.state_since) filter (where x.state = 'issued'
                                                              and e.state in ('refused', 'expired', 'cancelled', 'uncertain', 'failed')),
                   'account', exists (select 1 from private.signature_account(c.org_id)),
                   'send_auto', (select m.mode from private.autonomy_mode(c.org_id, 'send_signature_papers') m) = 'auto')
                 from docs.case_papers x
                 left join lateral (select y.state, y.state_since from docs.signature_envelopes y
                                    where y.paper_id = x.id and y.document_id = x.document_id
                                    order by y.created_at desc limit 1) e on true
                 where x.case_id = c.id),
      -- The client's account and the order of its facts (parity CA-030, CA-031).
      'account', (select jsonb_build_object(
                    'total', count(*) filter (where a.state <> 'sending'),
                    'transcribing', count(*) filter (where a.state = 'transcribing'),
                    'ready', count(*) filter (where a.state = 'ready'),
                    'failed', count(*) filter (where a.state = 'failed'),
                    'order', coalesce((select o.state from cases.account_order o where o.case_id = c.id), 'none'),
                    'client_answer', (select o.client_answer from cases.account_order o where o.case_id = c.id),
                    'since', (select o.state_since from cases.account_order o where o.case_id = c.id),
                    'questions_open', (select count(*) from cases.answers n where n.case_id = c.id and n.answer is null),
                    'unanswered', private.account_unanswered(c.id))
                  from cases.accounts a where a.case_id = c.id),
      -- The lawsuit and its petition (parity TB-016, IA-032): the plans, the ones to confirm or without the opposing
      -- party, and where the newest petition stands.
      'lawsuit', (select jsonb_build_object(
                    'planned', count(*) filter (where l.status = 'planned'),
                    'to_confirm', count(*) filter (where l.status = 'planned' and l.confirmed_at is null),
                    'no_opponent', count(*) filter (where l.status = 'planned' and l.opponent_name is null),
                    'piece', coalesce((select case when p.status = 'approved' and p.issue_missing is not null
                                                   then 'issue_missing'
                                                   -- A petition a lawyer sent ready, being made its PDF.
                                                   when p.status = 'receiving' then 'approved' else p.status end
                                       from lawsuits.pieces p where p.case_id = c.id
                                       order by p.updated_at desc limit 1), 'none'),
                    'piece_since', (select p.updated_at from lawsuits.pieces p where p.case_id = c.id
                                    order by p.updated_at desc limit 1))
                  from lawsuits.lawsuits l where l.case_id = c.id),
      -- The filing of each planned lawsuit (parity TB-072, TB-085, TB-092 to TB-097): its package in force and its
      -- newest filing with the batch it went in. A package is free to file when it is built, checked, nothing holds it
      -- and nothing of it may be at the court; its files wait for a lawyer's signature where its system takes them
      -- signed and OneJur may not sign them yet; a batch the lawyer did not stop himself is said stopped.
      'filing', (select jsonb_build_object(
                   'to_request', count(*) filter (where k.id is null and exists (
                                   select 1 from lawsuits.pieces p where p.lawsuit_id = l.id and p.status = 'issued')),
                   'alone', coalesce((select m.mode from private.autonomy_mode(c.org_id, 'request_package') m) = 'auto',
                                     false),
                   'building', count(*) filter (where k.status = 'building' or (f.free and f.needs_sign and f.may_sign)),
                   'checking', count(*) filter (where k.status = 'built' and k.hold_rule is null),
                   'failed', count(*) filter (where k.status = 'failed'),
                   'held', count(*) filter (where k.status = 'built' and k.hold_rule is not null
                                              and cardinality(k.holds) > 0),
                   'to_sign', count(*) filter (where f.free and f.needs_sign and not f.may_sign),
                   'ready', count(*) filter (where f.free and not f.needs_sign
                                               and not (s.state = 'released' and b.status = 'stopped'
                                                        and b.stopped_reason is distinct from 'lawyer_stopped')),
                   'running', count(*) filter (where s.state in ('reserved', 'sending') and s.held_at is null
                                                 and b.waiting_for is distinct from 'code'),
                   'code', count(*) filter (where s.state in ('reserved', 'sending') and b.waiting_for = 'code'),
                   'confirm', count(*) filter (where s.state = 'reserved' and s.held_at is not null
                                                 and s.confirmed_at is null),
                   'stopped', count(*) filter (where f.free and s.state = 'released' and b.status = 'stopped'
                                                 and b.stopped_reason is distinct from 'lawyer_stopped'),
                   'unknown', count(*) filter (where s.state = 'unknown'
                                                 and not exists (select 1 from filing.receipts r where r.lawsuit_id = l.id)),
                   'refused', count(*) filter (where s.state in ('refused', 'failed')),
                   'since', max(greatest(k.updated_at, s.updated_at, b.ended_at)))
                 from lawsuits.lawsuits l
                 left join filing.packages k on k.lawsuit_id = l.id and k.status <> 'cancelled'
                 left join lateral (select x.* from filing.submissions x where x.package_id = k.id
                                    order by x.created_at desc limit 1) s on true
                 left join filing.batches b on b.id = s.batch_id
                 cross join lateral (
                   select k.status = 'built' and k.hold_rule is not null and cardinality(k.holds) = 0
                            and (s.id is null or s.state in ('released', 'refused', 'failed', 'unavailable')) as free,
                          k.status = 'built' and private.package_needs_signing(k.id) as needs_sign,
                          k.status = 'built' and coalesce(private.package_sign_allowed(k.id), false) as may_sign) f
                 where l.case_id = c.id and l.status = 'planned'),
      -- What the lawsuits in court ask (caso-4 of the review): publications whose awareness the firm owes; deadlines
      -- OneJur counts, that wait for a person to confirm, open ones with the soonest day; hearings ahead (the next
      -- one's start, those whose client a notice owed cannot reach, those with nobody going) and past ones with no
      -- word of what they gave.
      'court', jsonb_build_object(
                 'ack_owed', (select count(*) from lawsuits.publications p
                              where p.case_id = c.id and p.org_id = c.org_id and p.ack_owed and p.active),
                 'ack_since', (select min(p.captured_at) from lawsuits.publications p
                               where p.case_id = c.id and p.org_id = c.org_id and p.ack_owed and p.active),
                 'counting', (select count(*) from lawsuits.deadlines d where d.case_id = c.id and d.status = 'counting'),
                 'to_confirm', (select count(*) from lawsuits.deadlines d
                                where d.case_id = c.id and d.status in ('to_confirm', 'review')),
                 'to_confirm_since', (select min(d.updated_at) from lawsuits.deadlines d
                                      where d.case_id = c.id and d.status in ('to_confirm', 'review')),
                 'open', (select count(*) from lawsuits.deadlines d where d.case_id = c.id and d.status = 'open'),
                 'next_due', (select min(coalesce(d.confirmed_on, d.due_on)) from lawsuits.deadlines d
                              where d.case_id = c.id and d.status = 'open'),
                 'next_hearing', (select min(h.starts_at) from lawsuits.hearings h
                                  where h.case_id = c.id and h.status = 'scheduled' and h.starts_at > now()),
                 'unnotified', (select count(distinct split_part(x.occurrence, ':', 1))
                                from private.notice_candidates(c.id) x
                                where x.kind in ('notice.hearing', 'notice.hearing_soon') and x.due_at <= now()
                                  and private.notice_blocker(c.org_id, x.wa_id) is not null),
                 'no_attendee', (select count(*) from lawsuits.hearings h
                                 where h.case_id = c.id and h.status = 'scheduled' and h.starts_at > now()
                                   and h.attendee_user is null and h.attendee_contact is null),
                 'unreported', (select count(*) from lawsuits.hearings h
                                where h.case_id = c.id and h.status = 'scheduled' and h.starts_at <= now()),
                 'unreported_since', (select min(h.starts_at) from lawsuits.hearings h
                                      where h.case_id = c.id and h.status = 'scheduled' and h.starts_at <= now()),
                 -- The court's side of the way (caso-v3): the latest hearing held, the first decision said to be the
                 -- judgment and the first payment published, each of a publication in force, its day at midnight in
                 -- Brasília.
                 'held_at', (select max(h.starts_at) from lawsuits.hearings h
                             where h.case_id = c.id and h.status = 'held'),
                 'decided_at', (select min(p.available_on)::timestamp at time zone 'America/Sao_Paulo'
                                from lawsuits.publications p
                                where p.case_id = c.id and p.org_id = c.org_id and p.active
                                  and p.category = 'decisao' and p.judgment),
                 'paid_at', (select min(p.available_on)::timestamp at time zone 'America/Sao_Paulo'
                             from lawsuits.publications p
                             where p.case_id = c.id and p.org_id = c.org_id and p.active
                               and p.category = 'pagamento')),
      'closed', case when c.stage in ('closed', 'refused')
                     then jsonb_build_object('by_one', c.closed_by_one, 'acknowledged', c.close_acked_at is not null)
                end
    )
  )
  from cases.cases c where c.id = p_case
$$;
