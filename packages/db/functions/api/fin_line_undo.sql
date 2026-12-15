-- Who enters in the books undoes what was decided of a line (FI-018, FI-062): what OneJur decided by its rule or by the
-- AI, or what a person decided, goes back to waiting for a person (private.finance_line_undo: the entries it wrote
-- cancelled with the reason, the bill reopened, the client's money undone, OneJur's act marked undone), and neither
-- the rule nor the AI decides it again. A closed month refuses a person (FI-072). On the record; the accounts and what
-- waits written again. Answers whether anything changed.
create or replace function api.fin_line_undo(p_line uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  l fin.statement_lines;
  e fin.entries;
  moved uuid[];
  acc uuid;
begin
  select x.* into l from fin.statement_lines x
  join fin.statements s on s.id = x.statement_id and s.status = 'done'
  where x.id = p_line and x.org_id = firm
  for update of x;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if l.state = 'pending' then
    return jsonb_build_object('changed', false);
  end if;
  if l.state = 'entered' then
    select * into e from fin.entries x where x.id = l.entry_id;
    if found and (private.finance_month_closed(firm, e.occurred_on) or private.finance_month_closed(firm, e.competence_on)) then
      raise exception 'month_closed' using errcode = '22023';
    end if;
  end if;
  moved := private.finance_line_undo(l.id, 'A linha do extrato foi desfeita na conciliação.');
  foreach acc in array (select array_agg(distinct a) from unnest(moved) a) loop
    perform private.finance_statement_gaps(acc);
  end loop;
  perform private.finance_apart_sync(firm);
  perform private.finance_lines_attention(firm);
  perform private.record_audit('fin.line_undone', firm, 'fin_statement_line', l.id::text,
    jsonb_build_object('state', l.state, 'by_one', l.decided_by_one, 'rule', l.decided_rule));
  return jsonb_build_object('changed', true);
end
$$;
