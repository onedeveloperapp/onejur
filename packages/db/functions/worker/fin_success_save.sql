-- An alvará's success fee written by OneJur (FI-046), as the rule decided it (exito-v1): a bill to receive of the case,
-- of its client, in "Honorários de êxito", tied to the court's fact, due five days later, once per alvará
-- (success:<fact>). A release of that alvará whose fees were already kept as revenue settles it at once from that
-- revenue (FI-061). On the trail, the case's timeline and OneJur's ledger (fin.fees_written). Answers the bill, or null.
create or replace function worker.fin_success_save(p_fact uuid, p_cents bigint, p_rule text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f lawsuits.facts;
  v_client record;
  v_center uuid;
  v_bill uuid;
  r fin.releases;
  e fin.entries;
  v_today date := private.brasilia_today();
begin
  select * into f from lawsuits.facts
  where id = p_fact and kind = 'alvara' and status <> 'corrected' and received_on is not null;
  if not found or coalesce(p_cents, 0) <= 0 or private.finance_opened_on(f.org_id) is null then
    return null;
  end if;
  select * into v_client from private.finance_case_client(f.case_id);
  select x.id into v_center from fin.cost_centers x join cases.cases c on c.area_id = x.area_id
  where c.id = f.case_id and x.org_id = f.org_id and x.archived_at is null;
  insert into fin.bills (org_id, direction, counterparty, category_id, cost_center_id, case_id, person_id, cents, due_on,
                         competence_on, origin_key, fact_id, source, by_one)
  values (f.org_id, 'receive', left(v_client.name, 120), private.finance_category(f.org_id, 'receita.exito'), v_center,
          f.case_id, v_client.person_id, p_cents, v_today + 5, v_today, 'success:' || f.id::text, f.id, 'success', true)
  on conflict (org_id, origin_key) where origin_key is not null do nothing
  returning id into v_bill;
  if v_bill is null then
    return null;
  end if;
  perform private.record_audit('fin.fees_written', f.org_id, 'case', f.case_id::text,
    jsonb_build_object('bills', 1, 'fact', f.id, 'rule', p_rule));
  perform private.record_event('case', f.case_id::text, f.org_id, 'case.fees_written',
    jsonb_build_object('bills', 1, 'fact', f.id));
  perform private.record_work('fin.fees_written', f.org_id, f.case_id, 'bill', v_bill::text);
  -- The fees a release of this alvará already kept as revenue settle it.
  select * into r from fin.releases x where x.fact_id = f.id and x.kept_at is not null and x.entry_id is not null;
  if found then
    select * into e from fin.entries x where x.id = r.entry_id and x.cancelled_at is null;
    if found then
      perform private.finance_bill_pay(v_bill, e.id, e.occurred_on, least(e.cents, p_cents), 0, 0, true);
    end if;
  else
    perform private.finance_bill_attention(v_bill);
  end if;
  return v_bill;
end
$$;
