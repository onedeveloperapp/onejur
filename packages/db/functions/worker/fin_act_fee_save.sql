-- A fee per act written by OneJur (FI-045), as the rule decided it (honorario-por-ato-v1): a bill to receive of the
-- case, of its client, in "Honorários contratuais", due a week later, once per act (origin_key the act's key:
-- hearing:<id> or appeal:<id>). On the trail, the case's timeline and OneJur's ledger (fin.fees_written). Answers
-- whether a bill was written.
create or replace function worker.fin_act_fee_save(p_key text, p_cents bigint, p_rule text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  t jsonb := worker.fin_act_fee_target(p_key);
  v_case uuid;
  v_org uuid;
  v_client record;
  v_center uuid;
  v_bill uuid;
  v_today date := private.brasilia_today();
begin
  if t is null or coalesce(p_cents, 0) <= 0 or (t ->> 'opened_on') is null then
    return false;
  end if;
  v_case := (t ->> 'case_id')::uuid;
  v_org := (t ->> 'org_id')::uuid;
  select * into v_client from private.finance_case_client(v_case);
  select x.id into v_center from fin.cost_centers x join cases.cases c on c.area_id = x.area_id
  where c.id = v_case and x.org_id = v_org and x.archived_at is null;
  insert into fin.bills (org_id, direction, counterparty, category_id, cost_center_id, case_id, person_id, cents, due_on,
                         competence_on, origin_key, source, by_one)
  values (v_org, 'receive', left(v_client.name, 120), private.finance_category(v_org, 'receita.contratuais'), v_center,
          v_case, v_client.person_id, p_cents, v_today + 7, v_today, p_key, 'act', true)
  on conflict (org_id, origin_key) where origin_key is not null do nothing
  returning id into v_bill;
  if v_bill is null then
    return false;
  end if;
  perform private.finance_bill_attention(v_bill);
  perform private.record_audit('fin.fees_written', v_org, 'case', v_case::text,
    jsonb_build_object('bills', 1, 'act', t ->> 'act', 'rule', p_rule));
  perform private.record_event('case', v_case::text, v_org, 'case.fees_written',
    jsonb_build_object('bills', 1, 'act', t ->> 'act'));
  perform private.record_work('fin.fees_written', v_org, v_case, 'bill', v_bill::text);
  return true;
end
$$;
