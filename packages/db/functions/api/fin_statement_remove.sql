-- Who enters in the books removes a statement imported by mistake, whole, with the reason, 3 to 300 letters (FI-021):
-- every line it brought is undone first (private.finance_line_undo: the entries its decisions wrote cancelled with the
-- reason, by OneJur or by a person, the bills they paid reopened, the client's money undone, OneJur's acts marked
-- undone; an entry written by hand it joined let go, kept), the other leg of a transfer in another statement waits
-- again, and its lines leave, so the same file can be imported again; the statement stays, removed, with who and why.
-- A closed month refuses a person (FI-072). On the record; the accounts and what waits written again.
create or replace function api.fin_statement_remove(p_statement uuid, p_reason text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  s fin.statements;
  l record;
  moved uuid[] := '{}';
  acc uuid;
  n int := 0;
begin
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  select * into s from fin.statements x where x.id = p_statement and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if s.status = 'removed' then
    raise exception 'statement_closed' using errcode = '22023';
  end if;
  if exists (
    select 1 from fin.statement_lines x
    join fin.entries e on e.id = x.entry_id
    where x.statement_id = s.id and x.state = 'entered'
      and (private.finance_month_closed(firm, e.occurred_on) or private.finance_month_closed(firm, e.competence_on))) then
    raise exception 'month_closed' using errcode = '22023';
  end if;
  for l in select x.id from fin.statement_lines x where x.statement_id = s.id and x.state <> 'pending' order by x.id loop
    moved := moved || private.finance_line_undo(l.id, left('O extrato foi removido: ' || v_reason, 300), false);
  end loop;
  -- The other legs of transfers this statement's lines made, in other statements, are OneJur's to decide again.
  for l in
    select distinct x.statement_id from fin.statement_lines x
    where x.org_id = firm and x.statement_id <> s.id and x.state = 'pending' and x.undone_at is null
      and x.account_id = any (moved)
  loop
    perform private.enqueue('fin.decide_lines', l.statement_id::text, firm);
  end loop;
  delete from fin.statement_lines where statement_id = s.id;
  get diagnostics n = row_count;
  update fin.statements
  set status = 'removed', removed_at = now(), removed_by = auth.uid(), removed_reason = v_reason,
      pdf_state = case when pdf_state = 'reading' then 'refused' else pdf_state end,
      pdf_problem = case when pdf_state = 'reading' then 'removed' else pdf_problem end
  where id = s.id;
  moved := moved || s.account_id;
  foreach acc in array (select array_agg(distinct a) from unnest(moved) a) loop
    perform private.finance_statement_gaps(acc);
  end loop;
  perform private.finance_apart_sync(firm);
  perform private.finance_lines_attention(firm);
  perform private.record_audit('fin.statement_removed', firm, 'fin_statement', s.id::text,
    jsonb_build_object('lines', n));
  return jsonb_build_object('lines', n);
end
$$;
