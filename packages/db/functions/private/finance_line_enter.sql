-- OneJur writes the entry of a line of a statement (FI-017, FI-019, FI-025, FI-060), the one writer of an entry the
-- conciliation or the AI decided: the line's value, day and memo, the kind and the category it was read as, marked as
-- OneJur's (source one) and recorded in what OneJur did (ops.work_ledger, the kind given), the line entered with the
-- rule that decided it. With no kind of work, the act is recorded by who acts on what the line was read as (the
-- client's money records reading an alvará or a part passed on). Answers the entry. The line must still wait, and
-- nobody's decision undone before.
create or replace function private.finance_line_enter(
  p_line uuid,
  p_kind text,
  p_category uuid,
  p_rule text,
  p_work text,
  p_cost_center uuid default null,
  p_counterparty text default null,
  p_case uuid default null,
  p_competence date default null,
  p_transfer uuid default null
) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l fin.statement_lines;
  saved uuid;
  work bigint;
begin
  select * into l from fin.statement_lines x where x.id = p_line for update;
  if not found or l.state <> 'pending' or l.undone_at is not null then
    raise exception 'line_decided' using errcode = '22023';
  end if;
  insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, description,
                           case_id, occurred_on, competence_on, transfer_id, statement_line_id, source, by_one)
  values (l.org_id, l.account_id, p_kind, l.cents, p_category, p_cost_center,
          nullif(left(btrim(coalesce(p_counterparty, '')), 120), ''), nullif(l.memo, ''), p_case, l.posted_on,
          date_trunc('month', coalesce(p_competence, l.posted_on))::date, p_transfer, l.id, 'one', true)
  returning id into saved;
  if p_work is not null then
    work := private.record_work(p_work, l.org_id, p_case, 'fin_statement_line', l.id::text);
    update fin.entries set work_id = work where id = saved;
  end if;
  update fin.statement_lines
  set state = 'entered', entry_id = saved, decided_by = null, decided_by_one = true, decided_rule = p_rule,
      decided_at = now(), decided_work_id = work
  where id = l.id;
  return saved;
end
$$;
