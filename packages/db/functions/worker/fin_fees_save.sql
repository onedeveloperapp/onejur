-- A case's fees written by OneJur (FI-043, FI-044), in the job's last transaction. With p_terms, a case with no fees
-- takes those terms in force (its client signed the fee contract): its fees are the terms', set by OneJur. Then, where
-- the books are open and its bills were not written yet, the bills the rule computed (honorarios-v1, p_bills: each
-- with its key, what it is, value, due day, competence and place in the series) are written once as bills to receive
-- of the case, of its client, in "Honorários contratuais", in the cost center of the case's area, each keyed by the
-- case and what it is (fees:<case>:<key>); the case's fees say when. On the trail, the case's timeline and OneJur's
-- ledger (fin.fees_written); a case in court no longer waits for fees. Answers how many bills were written.
create or replace function worker.fin_fees_save(p_case uuid, p_terms uuid, p_bills jsonb, p_rule text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
  t fin.fee_terms;
  cf fin.case_finance;
  v_category uuid;
  v_center uuid;
  v_client record;
  v_written int := 0;
  v_bill uuid;
  b jsonb;
begin
  select * into c from cases.cases where id = p_case;
  if not found then
    return 0;
  end if;
  insert into fin.case_finance (case_id, org_id) values (c.id, c.org_id) on conflict (case_id) do nothing;
  select * into cf from fin.case_finance where case_id = c.id for update;
  if p_terms is not null and cf.fees_set_at is null then
    select * into t from fin.fee_terms where id = p_terms and org_id = c.org_id;
    if found then
      update fin.case_finance
      set terms_id = t.id, fees_source = 'terms', entry_cents = t.entry_cents, installments = t.installments,
          installment_cents = t.installment_cents, monthly_cents = t.monthly_cents, monthly_months = t.monthly_months,
          success_percent = t.success_percent, success_min_cents = t.success_min_cents,
          settlement_percent = t.settlement_percent, hearing_cents = t.hearing_cents, appeal_cents = t.appeal_cents,
          late_fine_percent = t.late_fine_percent, late_interest_percent = t.late_interest_percent,
          fees_set_by = null, fees_set_at = now(), updated_at = now()
      where case_id = c.id
      returning * into cf;
      perform private.record_audit('fin.case_fees_set', c.org_id, 'case', c.id::text,
        jsonb_build_object('source', 'terms', 'terms', t.id));
      perform private.record_event('case', c.id::text, c.org_id, 'case.fees_set', jsonb_build_object('source', 'terms'));
    end if;
  end if;
  if cf.fees_set_at is not null and cf.bills_at is null and private.finance_opened_on(c.org_id) is not null
     and jsonb_typeof(p_bills) = 'array' then
    v_category := private.finance_category(c.org_id, 'receita.contratuais');
    select x.id into v_center from fin.cost_centers x
    where x.org_id = c.org_id and x.area_id = c.area_id and x.archived_at is null;
    select * into v_client from private.finance_case_client(c.id);
    for b in select * from jsonb_array_elements(p_bills) loop
      v_bill := null;
      insert into fin.bills (org_id, direction, counterparty, category_id, cost_center_id, case_id, person_id, cents,
                             due_on, competence_on, series_index, series_total, origin_key, source, by_one)
      values (c.org_id, 'receive', left(v_client.name, 120), v_category, v_center, c.id, v_client.person_id,
              (b ->> 'cents')::bigint, (b ->> 'dueOn')::date, (b ->> 'competenceOn')::date,
              nullif(b ->> 'index', '')::int, nullif(b ->> 'total', '')::int,
              'fees:' || c.id::text || ':' || (b ->> 'key'), 'fees', true)
      on conflict (org_id, origin_key) where origin_key is not null do nothing
      returning id into v_bill;
      if v_bill is not null then
        v_written := v_written + 1;
        perform private.finance_bill_attention(v_bill);
      end if;
    end loop;
    update fin.case_finance set bills_at = now(), updated_at = now() where case_id = c.id;
    perform private.record_audit('fin.fees_written', c.org_id, 'case', c.id::text,
      jsonb_build_object('bills', v_written, 'rule', p_rule));
    if v_written > 0 then
      perform private.record_event('case', c.id::text, c.org_id, 'case.fees_written',
        jsonb_build_object('bills', v_written));
      perform private.record_work('fin.fees_written', c.org_id, c.id, 'case', c.id::text);
    end if;
  end if;
  perform private.finance_fees_missing(c.id);
  return v_written;
end
$$;
