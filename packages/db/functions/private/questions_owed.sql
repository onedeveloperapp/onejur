-- The questions about what an account lacks that a conversation's client owes (parity AT-043, CA-032): the open ones of
-- the cases the person is a party of (an author, or who answers for a minor), the oldest case first and, in each, in
-- the order they were asked; none while a case is stopped until a meeting (AT-032) or once it is closed or refused.
create or replace function private.questions_owed(p_conversation uuid)
returns table (answer_id uuid, case_id uuid, question text, round smallint)
language sql stable security definer set search_path = ''
as $$
  select n.id, n.case_id, n.question, n.round
  from msg.conversations c
  join cases.cases k on k.org_id = c.org_id and k.stage not in ('closed', 'refused')
  join cases.answers n on n.case_id = k.id and n.answer is null
  where c.id = p_conversation and c.person_id is not null
    and exists (select 1 from cases.parties x where x.case_id = k.id and x.person_id = c.person_id)
    and not exists (select 1 from cases.case_pauses z where z.case_id = k.id and z.ended_at is null)
  order by k.opened_at, k.id, n.round, n.created_at, n.code
$$;
