-- What the rule of the case reads of a case (docs/PLANO.md 4.2; packages/rules caso.ts, CaseFacts): ids, counts and
-- instants, never a person's words, with the revision they were read at. Null for a case that is gone.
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
      -- The newest link of the case: open while it lives and its days last, ended once ended or past them.
      'link', coalesce((select jsonb_build_object(
                          'state', case when l.ended_at is null and l.expires_at > now() then 'open' else 'ended' end,
                          'made_at', l.made_at, 'sent_at', l.sent_at, 'opened_at', l.opened_at,
                          'expires_at', l.expires_at)
                        from cases.client_link_state l where l.case_id = c.id
                        order by (l.ended_at is null) desc, l.made_at desc limit 1),
                       jsonb_build_object('state', 'none')),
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
                                                   then 'issue_missing' else p.status end
                                       from lawsuits.pieces p where p.case_id = c.id
                                       order by p.updated_at desc limit 1), 'none'),
                    'piece_since', (select p.updated_at from lawsuits.pieces p where p.case_id = c.id
                                    order by p.updated_at desc limit 1))
                  from lawsuits.lawsuits l where l.case_id = c.id),
      'closed', case when c.stage in ('closed', 'refused')
                     then jsonb_build_object('by_one', c.closed_by_one, 'acknowledged', c.close_acked_at is not null)
                end
    )
  )
  from cases.cases c where c.id = p_case
$$;
