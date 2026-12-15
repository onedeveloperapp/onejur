-- What came of the AI's reading of a statement's lines (FI-019; fin.categorize_lines), applied in the transaction that
-- ends the job. Each answer names a line handed (still waiting, never asked), a category of the firm in force, who the
-- money was of as the memo says it, and whether the model is sure. A sure answer, in a category that fits the way of the
-- money, is the line's entry where the firm lets OneJur (the decision finance_lines in auto), marked as OneJur's and on
-- the ledger (fin.line_entered); anything else is kept on the line as OneJur's suggestion, which opens the panel of a
-- person already chosen. Every line handed is asked once, answered or not (p_asked). The statement with lines left to
-- ask is enqueued again. Answers how many were entered and suggested.
create or replace function worker.lines_categorized(p_statement uuid, p_run uuid, p_answers jsonb, p_asked uuid[])
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s fin.statements;
  a jsonb;
  l fin.statement_lines;
  c fin.categories;
  v_mode text;
  v_kind text;
  v_who text;
  v_sure boolean;
  v_entered int := 0;
  v_suggested int := 0;
begin
  select * into s from fin.statements x where x.id = p_statement for update;
  if not found or s.status <> 'done' then
    return jsonb_build_object('entered', 0, 'suggested', 0, 'state', 'gone');
  end if;
  v_mode := (select m.mode from private.autonomy_mode(s.org_id, 'finance_lines') m);
  for a in select x from jsonb_array_elements(case when jsonb_typeof(p_answers) = 'array' then p_answers
                                                   else '[]'::jsonb end) x loop
    select * into l from fin.statement_lines x
    where x.id = (a ->> 'line')::uuid and x.statement_id = s.id and x.id = any (coalesce(p_asked, '{}'))
      and x.state = 'pending' and not x.ai_asked and x.undone_at is null and x.repeat_of is null
    for update;
    continue when not found;
    c := null;
    select * into c from fin.categories x
    where x.id = nullif(a ->> 'category', '')::uuid and x.org_id = s.org_id and x.archived_at is null;
    v_kind := case
      when c.id is null then null
      when c.kind = 'income' and l.cents > 0 then 'income'
      when c.kind = 'expense' and l.cents < 0 then 'expense'
      when c.kind = 'client_money' then 'client_money'
      when c.kind = 'partner_in' and l.cents > 0 then 'partner'
      when c.kind = 'partner_out' and l.cents < 0 then 'partner'
    end;
    v_who := nullif(left(btrim(regexp_replace(coalesce(a ->> 'who', ''), '\s+', ' ', 'g')), 120), '');
    v_sure := coalesce((a ->> 'sure')::boolean, false) and v_kind is not null;
    update fin.statement_lines
    set ai_asked = true, ai_run_id = p_run, ai_category_id = case when v_kind is not null then c.id end,
        ai_counterparty = v_who, ai_sure = v_sure
    where id = l.id;
    if v_sure and v_mode = 'auto' then
      perform private.finance_line_enter(l.id, v_kind, c.id, 'categorizacao-v1', 'fin.line_entered',
        p_counterparty => v_who);
      v_entered := v_entered + 1;
    else
      v_suggested := v_suggested + 1;
    end if;
  end loop;
  -- A line handed and left unanswered is asked no more: it waits for a person.
  update fin.statement_lines x set ai_asked = true, ai_run_id = coalesce(x.ai_run_id, p_run)
  where x.statement_id = s.id and x.id = any (coalesce(p_asked, '{}')) and not x.ai_asked;
  update fin.statements set ai_asked_at = coalesce(ai_asked_at, now()) where id = s.id;
  if v_entered > 0 then
    perform private.finance_statement_gaps(s.account_id);
    perform private.finance_apart_sync(s.org_id);
  end if;
  perform private.finance_lines_attention(s.org_id);
  if exists (select 1 from fin.statement_lines x
             where x.statement_id = s.id and x.state = 'pending' and not x.ai_asked and x.repeat_of is null
               and x.undone_at is null) then
    perform private.enqueue('fin.categorize_lines', s.id::text, s.org_id);
  end if;
  perform private.record_audit('fin.lines_categorized', s.org_id, 'fin_statement', s.id::text,
    jsonb_build_object('entered', v_entered, 'suggested', v_suggested, 'asked', coalesce(cardinality(p_asked), 0)));
  return jsonb_build_object('entered', v_entered, 'suggested', v_suggested, 'state', 'read');
end
$$;
