-- What a client's link shows of their case (docs/PLANO.md 4.3; parity CA-063, CA-066, CA-067, CA-072, AT-031): the
-- case's number, area and stage and with whom it is, the lawyer who answers for it while still of the firm, its
-- lawsuits with their court, comarca, unit and the day they were filed, what the case asks of this client, what they
-- sign and their account; never another claimant's data nor the firm's note. Read by the link and, for the number the
-- client registered, by OneJur's turn ("Como está o meu processo?"), so both tell the same.
create or replace function private.link_facts(p_case uuid, p_party uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'case', (select jsonb_build_object('number', c.number, 'area', ar.name, 'stage', c.stage,
                                       'holder', st.holder, 'why', st.why)
             from cases.cases c
             left join core.firm_areas ar on ar.id = c.area_id
             left join cases.case_state st on st.case_id = c.id
             where c.id = p_case),
    -- What the case asks of this client (theirs and the case's own), each with where it stands and, refused, the
    -- reason they read; never another claimant's.
    'needs', coalesce((select jsonb_agg(jsonb_build_object(
                         'id', n.id, 'key', n.key, 'name', n.name, 'kind', n.kind, 'essential', n.essential,
                         'state', n.state, 'reason', n.reason,
                         'sent', (select count(*) from docs.case_documents d where d.need_id = n.id and d.state <> 'sending'))
                         order by n.essential desc, n.created_at, n.key)
                       from cases.needs n
                       where n.case_id = p_case and (n.party_id = p_party or n.party_id is null)), '[]'::jsonb),
    -- What this client signs (parity CA-072): each issued paper of theirs by its newest request to sign, with their
    -- own address at the provider while it waits; never another claimant's.
    'signatures', coalesce((select jsonb_agg(jsonb_build_object(
                              'id', e.id, 'kind', x.kind, 'state', e.state, 'method', e.method,
                              'url', case when e.state = 'open' then sg ->> 'sign_url' end,
                              'signed_at', coalesce(e.signed_at::text, sg ->> 'signed_at'))
                              order by x.created_at)
                            from docs.case_papers x
                            join lateral (select y.* from docs.signature_envelopes y
                                          where y.paper_id = x.id and y.document_id = x.document_id
                                          order by y.created_at desc limit 1) e on true
                            left join lateral (select z from jsonb_array_elements(e.signers) z
                                               where z ->> 'party_id' = p_party::text limit 1) w(sg) on true
                            where x.case_id = p_case and x.party_id = p_party and x.state = 'issued'
                              and e.state in ('open', 'signed')), '[]'::jsonb),
    -- The client's account (parity CA-073): whether the case asks it now (its papers signed), how many came and where
    -- they stand, and the order of the facts to confirm, only once it is the case's (ready) and while not answered.
    'account', (select jsonb_build_object(
                  'asked', exists (select 1 from docs.case_papers x where x.case_id = p_case and x.state = 'issued')
                           and not exists (select 1 from docs.case_papers x
                                           left join lateral (select y.state from docs.signature_envelopes y
                                                              where y.paper_id = x.id and y.document_id = x.document_id
                                                              order by y.created_at desc limit 1) e on true
                                           where x.case_id = p_case and x.state = 'issued'
                                             and e.state is distinct from 'signed'),
                  'sent', (select count(*) from cases.accounts w where w.case_id = p_case and w.state <> 'sending'),
                  'transcribing', (select count(*) from cases.accounts w where w.case_id = p_case
                                   and w.state = 'transcribing'),
                  -- The questions about what the account lacks, still open, in the order they were asked.
                  'questions', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'question', n.question)
                                                          order by n.round, n.created_at)
                                         from cases.answers n where n.case_id = p_case and n.answer is null),
                                        '[]'::jsonb),
                  'order', (select jsonb_build_object('state', o.state, 'answer', o.client_answer,
                                                      'chronology', case when o.state = 'ready' then o.chronology end)
                            from cases.account_order o where o.case_id = p_case))),
    -- The lawyer who answers for the case, only while still of the firm.
    'lawyer', (select pr.display_name from cases.cases c
               join core.memberships m on m.org_id = c.org_id and m.user_id = c.responsible_id
               join core.profiles pr on pr.id = m.user_id
               where c.id = p_case),
    -- The facts of the petition for the client to check (IA-044): the newest, while they wait or once answered.
    'piece_facts', (select jsonb_build_object('status', f.status, 'body', f.body, 'version', f.version,
                                              'answered_at', f.answered_at)
                    from lawsuits.piece_facts f
                    where f.case_id = p_case and f.status in ('ready', 'confirmed', 'corrected')
                    order by f.updated_at desc limit 1),
    -- The case's lawsuits: the number, the court, the comarca and unit, the class and the day filed.
    'lawsuits', coalesce((select jsonb_agg(jsonb_build_object(
                            'cnj', l.cnj, 'court', l.court, 'court_name', ct.name, 'comarca', l.comarca, 'unit', l.unit,
                            'class_name', l.class_name, 'filed_on', l.filed_on)
                            order by l.filed_on nulls last, l.created_at)
                          from lawsuits.lawsuits l join ref.courts ct on ct.acronym = l.court
                          -- A planned lawsuit is not one yet: the client is told of it once it is filed.
                          where l.case_id = p_case and l.status <> 'planned'), '[]'::jsonb))
$$;
