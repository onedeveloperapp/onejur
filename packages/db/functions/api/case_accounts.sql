-- The account of a case, as its card reads it (parity CA-030, CA-031, CA-032), for a person of the firm at aal2: each
-- account with who sent it, its text (written or transcribed) and where it stands; the order of the facts OneJur
-- wrote, with what is still missing, the questions, the other party and the place, the client's answer and its
-- rounds; and the answers given; and whether the reader may go on without the answers (a sócio or an advogado, never
-- in a support visit), so the card offers it only to them (the review of 2026-12-17, caso-19). Null for a case not of
-- the reader's firm.
create or replace function api.case_accounts(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', a.id, 'source', a.source, 'kind', a.kind, 'file_id', a.file_id, 'text', a.text,
                  'state', a.state, 'failed_code', a.failed_code, 'created_at', a.created_at, 'ready_at', a.ready_at,
                  'by', (select p.display_name from core.profiles p where p.id = a.created_by),
                  'file', (select jsonb_build_object('name', f.name, 'mime', f.mime, 'bucket', f.bucket, 'path', f.path,
                                                     'state', f.state)
                           from docs.files f where f.id = a.file_id),
                  'person', (select pp.full_name from cases.parties x join core.people pp on pp.id = x.person_id
                             where x.id = a.party_id))
                  order by a.created_at)
                from cases.accounts a where a.case_id = c.id and a.state <> 'sending'), '[]'::jsonb),
    'order', (select jsonb_build_object(
                'state', o.state, 'state_since', o.state_since, 'chronology', o.chronology, 'missing', o.missing,
                'questions', o.questions, 'opponent', o.opponent, 'place', o.place, 'failed_code', o.failed_code,
                'approval_id', o.approval_id, 'decided_how', o.decided_how, 'rounds', o.rounds,
                'client_answer', o.client_answer, 'client_note', o.client_note, 'client_at', o.client_at,
                'go_on_at', o.go_on_at,
                'go_on_by', (select p.display_name from core.profiles p where p.id = o.go_on_by),
                'unanswered', private.account_unanswered(o.case_id))
              from cases.account_order o where o.case_id = c.id),
    'answers', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', n.id, 'round', n.round, 'code', n.code, 'question', n.question, 'answer', n.answer,
                 'answered_by', n.answered_by, 'answered_at', n.answered_at, 'channel', n.channel)
                 order by n.round, n.created_at)
               from cases.answers n where n.case_id = c.id), '[]'::jsonb),
    'can_go_on', coalesce(m.firm_function in ('socio', 'advogado'), false)
                 and current_setting('app.visit', true) is distinct from 'on')
  from core.memberships m
  join cases.cases c on c.org_id = m.org_id and c.id = p_case
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
$$;
