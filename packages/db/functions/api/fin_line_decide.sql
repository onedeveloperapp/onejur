-- Who enters in the books decides a line of a statement that waits (FI-018): the line is nothing (the same money the
-- bank sent twice, or nothing the books keep); or an entry of a kind and a category of the firm, with its cost center,
-- who and the case, optional; or the payment of an open bill of its way (the bill's entry, the rest kept open when the
-- line pays a part, what came above said as the bill's extra); or the entry written by hand it shows, joined and never
-- counted twice. The words a person keeps (already as the rule compares them, 3 to 80 letters) become a rule of the
-- firm for the money's way, and OneJur goes over the other lines that wait with it (fin.decide_lines). A closed month
-- refuses a person (FI-072). The person's own act: never on OneJur's ledger. On the record; the accounts and what waits
-- written again. Answers the entry and the rule.
create or replace function api.fin_line_decide(p_line uuid, p_fields jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_as text := coalesce(p_fields ->> 'as', '');
  v_kind text := nullif(btrim(coalesce(p_fields ->> 'kind', '')), '');
  v_counterparty text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'counterparty', ''), '\s+', ' ', 'g')), '');
  v_words text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'rule_words', ''), '\s+', ' ', 'g')), '');
  v_category uuid;
  v_center uuid;
  v_case uuid;
  v_bill uuid;
  v_entry uuid;
  v_rule uuid;
  l fin.statement_lines;
  b fin.bills;
  v_amount bigint;
  problem text;
  st record;
begin
  begin
    v_category := nullif(p_fields ->> 'category_id', '')::uuid;
    v_center := nullif(p_fields ->> 'cost_center_id', '')::uuid;
    v_case := nullif(p_fields ->> 'case_id', '')::uuid;
    v_bill := nullif(p_fields ->> 'bill_id', '')::uuid;
    v_entry := nullif(p_fields ->> 'entry_id', '')::uuid;
  exception when others then
    raise exception 'fields' using errcode = '22023';
  end;
  select x.* into l from fin.statement_lines x
  join fin.statements s on s.id = x.statement_id and s.status = 'done'
  where x.id = p_line and x.org_id = firm
  for update of x;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if l.state <> 'pending' then
    raise exception 'line_decided' using errcode = '22023';
  end if;
  if v_as <> 'nothing' and private.finance_month_closed(firm, l.posted_on) then
    raise exception 'month_closed' using errcode = '22023';
  end if;
  if v_counterparty is not null and char_length(v_counterparty) > 120 then
    raise exception 'text' using errcode = '22023';
  end if;
  if v_words is not null and (char_length(v_words) not between 3 and 80 or v_words !~ '^[a-z0-9]+( [a-z0-9]+)*$') then
    raise exception 'rule_words' using errcode = '22023';
  end if;
  if v_words is not null and v_as not in ('nothing', 'entry') then
    raise exception 'rule_words' using errcode = '22023';
  end if;

  if v_as = 'nothing' then
    update fin.statement_lines
    set state = 'ignored', decided_by = auth.uid(), decided_by_one = false, decided_rule = null, decided_at = now(),
        decided_work_id = null
    where id = l.id;
    v_entry := null;

  elsif v_as = 'entry' then
    if v_kind is null or v_kind = 'transfer' then
      raise exception 'kind' using errcode = '22023';
    end if;
    problem := private.finance_entry_problem(firm, l.account_id, v_kind, l.cents, v_category, v_center, v_case,
                                             l.posted_on);
    if problem is null and v_kind = 'partner' and not exists (
      select 1 from fin.categories c where c.id = v_category
        and c.kind = case when l.cents > 0 then 'partner_in' else 'partner_out' end) then
      problem := 'category';
    end if;
    if problem is not null then
      raise exception '%', problem using errcode = '22023';
    end if;
    insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, description,
                             case_id, occurred_on, competence_on, statement_line_id, created_by)
    values (firm, l.account_id, v_kind, l.cents, v_category, v_center, v_counterparty, nullif(l.memo, ''), v_case,
            l.posted_on, date_trunc('month', l.posted_on)::date, l.id, auth.uid())
    returning id into v_entry;
    update fin.statement_lines
    set state = 'entered', entry_id = v_entry, decided_by = auth.uid(), decided_by_one = false, decided_rule = null,
        decided_at = now(), decided_work_id = null
    where id = l.id;

  elsif v_as = 'bill' then
    select * into b from fin.bills x
    where x.id = v_bill and x.org_id = firm and x.status = 'open'
      and x.direction = case when l.cents > 0 then 'receive' else 'pay' end
    for update;
    if not found then
      raise exception 'bill' using errcode = '22023';
    end if;
    v_amount := abs(l.cents);
    select c.kind into v_kind from fin.categories c where c.id = b.category_id;
    v_kind := case
      when v_kind = 'client_money' then 'client_money'
      when v_kind in ('partner_in', 'partner_out') then 'partner'
      when b.direction = 'pay' then 'expense'
      else 'income'
    end;
    insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, description,
                             case_id, occurred_on, competence_on, statement_line_id, created_by)
    values (firm, l.account_id, v_kind, l.cents,
            coalesce(b.category_id, private.finance_category(firm,
              case when b.direction = 'pay' then 'despesa.outras' else 'receita.outras' end)),
            b.cost_center_id, b.counterparty, nullif(l.memo, ''), b.case_id, l.posted_on, b.competence_on, l.id,
            auth.uid())
    returning id into v_entry;
    perform private.finance_bill_pay(b.id, v_entry, l.posted_on, least(v_amount, b.cents - b.paid_cents),
      greatest(v_amount - (b.cents - b.paid_cents), 0), 0, false);
    update fin.statement_lines
    set state = 'entered', entry_id = v_entry, decided_by = auth.uid(), decided_by_one = false, decided_rule = null,
        decided_at = now(), decided_work_id = null
    where id = l.id;

  elsif v_as = 'join' then
    update fin.entries e set statement_line_id = l.id
    where e.id = v_entry and e.org_id = firm and e.account_id = l.account_id and e.cents = l.cents
      and e.cancelled_at is null and e.statement_line_id is null
    returning e.id into v_entry;
    if v_entry is null then
      raise exception 'entry' using errcode = '22023';
    end if;
    update fin.statement_lines
    set state = 'matched', entry_id = v_entry, decided_by = auth.uid(), decided_by_one = false, decided_rule = null,
        decided_at = now(), decided_work_id = null
    where id = l.id;

  else
    raise exception 'as' using errcode = '22023';
  end if;

  if v_words is not null then
    insert into fin.rules (org_id, words, direction, kind, category_id, cost_center_id, counterparty, created_by)
    values (firm, v_words, case when l.cents > 0 then 'in' else 'out' end,
            case when v_as = 'nothing' then 'nothing' else v_kind end,
            case when v_as = 'nothing' then null else v_category end,
            case when v_as = 'nothing' then null else v_center end,
            case when v_as = 'nothing' then null else v_counterparty end, auth.uid())
    on conflict (org_id, direction, lower(words)) do update
    set kind = excluded.kind, category_id = excluded.category_id, cost_center_id = excluded.cost_center_id,
        counterparty = excluded.counterparty, created_by = excluded.created_by, created_at = now()
    returning id into v_rule;
    -- OneJur goes over the other lines that wait with the rule just kept.
    for st in
      select distinct x.statement_id as id
      from fin.statement_lines x
      join fin.statements s on s.id = x.statement_id and s.status = 'done'
      where x.org_id = firm and x.state = 'pending' and x.undone_at is null and x.repeat_of is null
      limit greatest(coalesce(((select private.knobs()) -> 'finance_lines' ->> 'rule_statements')::int, 50), 1)
    loop
      perform private.enqueue('fin.decide_lines', st.id::text, firm);
    end loop;
  end if;

  perform private.finance_statement_gaps(l.account_id);
  if v_kind = 'client_money' then
    perform private.finance_apart_sync(firm);
  end if;
  perform private.finance_lines_attention(firm);
  perform private.record_audit('fin.line_decided', firm, 'fin_statement_line', l.id::text,
    jsonb_build_object('as', v_as, 'kind', v_kind, 'rule', v_rule is not null));
  return jsonb_build_object('entry', v_entry, 'rule', v_rule);
end
$$;
