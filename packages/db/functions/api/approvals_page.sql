-- The queue of the AI's answers that wait for a person (parity TR-047): /aprovacoes, out of the menu, for who reviews
-- many in a row; every answer of the firm that waits, the oldest first, 30 a page, with its task, its case, whether the
-- reader's function decides it and, for the answers this page decides itself (a document's check, the order of an
-- account's facts), what the AI answered; and the latest 8 decided, with who and when. Never a piece's text: a piece
-- is decided on its own page. Null outside a firm.
create or replace function api.approvals_page(p_page int) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with firm as (select private.firm() as id, private.firm_function() as fn, greatest(coalesce(p_page, 1), 1) as page),
  pending as (
    select a.*, row_number() over (order by a.created_at, a.id) as n
    from ai.approvals a where a.org_id = (select id from firm) and a.status = 'pending'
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
          'output', case when p.task in ('caso.documento.conferencia', 'caso.relato.cronologia') then r.output end,
          'document', (select jsonb_build_object('id', d.id, 'kind', d.kind, 'file_id', d.file_id)
                       from docs.case_documents d where d.approval_id = p.id limit 1))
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
