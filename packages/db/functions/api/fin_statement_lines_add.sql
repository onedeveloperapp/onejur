-- A page of the lines of a statement in course (FI-014, FI-015), at most finance_lines.lines_per_call: each known by
-- the bank's id or its key, a possible repetition said and never dropped (private.finance_lines_insert). On the record
-- with the page's counts. Answers how many were added, known, repeated and left out of the books' days.
create or replace function api.fin_statement_lines_add(p_statement uuid, p_lines jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  most int := greatest(coalesce(((select private.knobs()) -> 'finance_lines' ->> 'lines_per_call')::int, 500), 1);
  s fin.statements;
  counts jsonb;
begin
  select * into s from fin.statements x where x.id = p_statement and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if s.status <> 'open' or s.format = 'pdf' then
    raise exception 'statement_closed' using errcode = '22023';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > most then
    raise exception 'lines' using errcode = '22023';
  end if;
  counts := private.finance_lines_insert(s.id, p_lines);
  perform private.record_audit('fin.statement_lines_added', firm, 'fin_statement', s.id::text, counts);
  return counts;
end
$$;
