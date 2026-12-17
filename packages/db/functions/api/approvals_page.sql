-- The queue of the AI's answers that wait for a person (parity TR-047): /aprovacoes, out of the menu, for who reviews
-- many in a row; only the answers this page decides itself (a document's check, the order of an account's facts),
-- picked, counted and paged in the same read, so a page never counts what it does not hold (every other answer waits
-- on its own card of the case, where the center of what waits leads), the oldest first, 30 a page, with its task, its
-- case, whether the reader's function decides it, what the AI answered and, for an order of the facts, what it is
-- checked against: the client's accounts as they came and, when the order before it was sent back, the note and the
-- order it answers; and the latest 8 decided, with who and when. Never a piece's text: a piece is decided on its own
-- card. Null outside a firm.
create or replace function api.approvals_page(p_page int) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.firm() as id, private.firm_function() as fn, greatest(coalesce(p_page, 1), 1) as page),
  pending as (
    select a.*, row_number() over (order by a.created_at, a.id) as n
    from ai.approvals a
    where a.org_id = (select id from firm) and a.status = 'pending'
      and a.task in ('caso.documento.conferencia', 'caso.relato.cronologia')
  )
  select case when (select id from firm) is null then null else jsonb_build_object(
    'total', (select count(*)::int from pending),
    'page', (select page from firm),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id, 'task', p.task, 'task_name', t.name, 'revisable', t.revisable, 'case_id', p.case_id,
          'case_number', c.number,
          'client', (select pe.full_name from cases.parties x join core.people pe on pe.id = x.person_id
                     where x.case_id = p.case_id order by x.position limit 1),
          'created_at', p.created_at,
          'can_decide', (select fn from firm) = any (p.approver_functions),
          'output', r.output,
          'document', (select jsonb_build_object('id', d.id, 'kind', d.kind, 'file_id', d.file_id)
                       from docs.case_documents d where d.approval_id = p.id limit 1),
          'account', case when p.task = 'caso.relato.cronologia' then jsonb_build_object(
            'texts', coalesce((select jsonb_agg(ac.text order by ac.created_at)
                               from cases.accounts ac
                               where ac.case_id = p.case_id and ac.org_id = p.org_id and ac.state = 'ready'
                                 and ac.text is not null), '[]'::jsonb),
            -- The order decided last before this one, when it was sent back: what was asked and what it answers.
            'returned', (select case when x.status = 'returned'
                                     then jsonb_build_object('note', x.decision_note,
                                                             'cronologia', xr.output ->> 'cronologia') end
                         from ai.approvals x
                         left join ai.runs xr on xr.id = x.run_id
                         where x.org_id = p.org_id and x.case_id = p.case_id and x.task = p.task
                           and x.status <> 'pending' and x.decided_at <= p.created_at
                         order by x.decided_at desc limit 1)) end)
        order by p.n)
      from pending p
      join ai.tasks t on t.key = p.task
      left join ai.runs r on r.id = p.run_id
      left join cases.cases c on c.id = p.case_id
      where p.n > ((select page from firm) - 1) * 30 and p.n <= (select page from firm) * 30), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', a.id, 'task_name', t.name, 'status', a.status, 'edited', a.edited, 'case_id', a.case_id,
          'case_number', c.number, 'decided_at', a.decided_at,
          'decided_by', (select pr.display_name from core.profiles pr where pr.id = a.decided_by))
        order by a.decided_at desc)
      from (select * from ai.approvals x
            where x.org_id = (select id from firm) and x.status <> 'pending' and x.decided_at is not null
              and not x.decided_auto
            order by x.decided_at desc limit 8) a
      join ai.tasks t on t.key = a.task
      left join cases.cases c on c.id = a.case_id), '[]'::jsonb)
  ) end
$$;
