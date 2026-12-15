-- What the AI reads of a statement's lines no rule decided (FI-019; fin.categorize_lines): the firm's chart (its
-- categories in force but the transfer's, in a stable order, which the worker numbers) and a few dozen lines that wait
-- and were never asked (finance_lines.ai_lines_per_run), each with its day, value and memo; the worker takes out of each
-- memo what identifies a person before the model reads it. Null when nothing is left to ask or the statement is no
-- longer done. Only the worker.
create or replace function worker.categorize_target(p_statement uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s fin.statements;
  per_run int := least(greatest(coalesce(((select private.knobs()) -> 'finance_lines' ->> 'ai_lines_per_run')::int, 40),
                                1), 60);
  v_lines jsonb;
begin
  select * into s from fin.statements x where x.id = p_statement;
  if not found or s.status <> 'done' or private.finance_opened_on(s.org_id) is null then
    return null;
  end if;
  select jsonb_agg(jsonb_build_object('id', q.id, 'posted_on', q.posted_on, 'cents', q.cents, 'memo', q.memo)
                   order by q.posted_on, q.id)
  into v_lines
  from (
    select l.id, l.posted_on, l.cents, l.memo
    from fin.statement_lines l
    where l.statement_id = s.id and l.state = 'pending' and not l.ai_asked and l.repeat_of is null
      and l.undone_at is null
    order by l.posted_on, l.id
    limit per_run
  ) q;
  if v_lines is null then
    return null;
  end if;
  return jsonb_build_object(
    'org_id', s.org_id,
    'statement_id', s.id,
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'name', c.name)
                       order by c.kind, c.position, c.name, c.id)
      from fin.categories c
      where c.org_id = s.org_id and c.archived_at is null and c.kind <> 'transfer'), '[]'::jsonb),
    'lines', v_lines);
end
$$;
