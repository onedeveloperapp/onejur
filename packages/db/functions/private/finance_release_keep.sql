-- What the firm kept of a release becomes its revenue (FI-061): once a release that fell in an account of the firm (its
-- credit known in the books, received_entry_id) is split, the fees and the costs the firm kept leave the client's money
-- and enter as revenue in that account, on the day of the split: entries that move nothing, written by OneJur. The fees
-- kept settle that alvará's success fee (success:<fact>); the costs kept settle the case's reimbursements still owed,
-- oldest first, each with an entry of its own, and what is left is revenue of its own. Once per release (kept_at); the
-- fees' revenue entry is kept on the release (entry_id), so a success fee written after settles from it.
create or replace function private.finance_release_keep(p_release uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r fin.releases;
  credit fin.entries;
  v_fees bigint;
  v_costs bigint;
  v_today date := private.brasilia_today();
  v_client uuid;
  v_fee_category uuid;
  v_cost_category uuid;
  v_name text;
  v_center uuid;
  v_income uuid;
  v_entry uuid;
  b fin.bills;
  v_rest bigint;
  v_part bigint;
begin
  select * into r from fin.releases where id = p_release for update;
  if not found or r.status <> 'split' or r.path <> 'firm' or r.received_entry_id is null or r.kept_at is not null then
    return;
  end if;
  select * into credit from fin.entries where id = r.received_entry_id and cancelled_at is null;
  if not found then
    return;
  end if;
  v_name := (private.finance_case_client(r.case_id)).name;
  select coalesce(sum(s.fees_cents), 0), coalesce(sum(s.costs_cents), 0) into v_fees, v_costs
  from fin.shares s where s.release_id = r.id;
  v_client := private.finance_category(r.org_id, 'cliente.recebido');
  v_fee_category := coalesce(
    (select b2.category_id from fin.bills b2 where b2.org_id = r.org_id and b2.origin_key = 'success:' || r.fact_id),
    private.finance_category(r.org_id, 'receita.exito'));
  v_cost_category := private.finance_category(r.org_id, 'receita.reembolso');
  select c.id into v_center from fin.cost_centers c join cases.cases k on k.area_id = c.area_id
  where k.id = r.case_id and c.org_id = r.org_id and c.archived_at is null;
  if v_client is null then
    return;
  end if;

  if v_fees > 0 and v_fee_category is not null then
    insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, case_id,
                             occurred_on, competence_on, source, by_one)
    values (r.org_id, credit.account_id, 'client_money', -v_fees, v_client, v_center, v_name, r.case_id, v_today,
            date_trunc('month', v_today)::date, 'one', true);
    insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, case_id,
                             occurred_on, competence_on, source, by_one)
    values (r.org_id, credit.account_id, 'income', v_fees, v_fee_category, v_center, v_name, r.case_id, v_today,
            date_trunc('month', v_today)::date, 'one', true)
    returning id into v_income;
    select * into b from fin.bills x
    where x.org_id = r.org_id and x.origin_key = 'success:' || r.fact_id and x.status = 'open' for update;
    if found then
      perform private.finance_bill_pay(b.id, v_income, v_today, least(v_fees, b.cents - b.paid_cents), 0, 0, true);
    end if;
  end if;

  if v_costs > 0 and v_cost_category is not null then
    insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, case_id,
                             occurred_on, competence_on, source, by_one)
    values (r.org_id, credit.account_id, 'client_money', -v_costs, v_client, v_center, v_name, r.case_id, v_today,
            date_trunc('month', v_today)::date, 'one', true);
    v_rest := v_costs;
    for b in
      select * from fin.bills x
      where x.org_id = r.org_id and x.case_id = r.case_id and x.source = 'cost' and x.direction = 'receive'
        and x.status = 'open'
      order by x.due_on, x.created_at, x.id
      for update
    loop
      exit when v_rest <= 0;
      v_part := least(v_rest, b.cents - b.paid_cents);
      continue when v_part <= 0;
      insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, case_id,
                               occurred_on, competence_on, source, by_one)
      values (r.org_id, credit.account_id, 'income', v_part, coalesce(b.category_id, v_cost_category), v_center, v_name,
              r.case_id, v_today, date_trunc('month', v_today)::date, 'one', true)
      returning id into v_entry;
      perform private.finance_bill_pay(b.id, v_entry, v_today, v_part, 0, 0, true);
      v_rest := v_rest - v_part;
    end loop;
    if v_rest > 0 then
      insert into fin.entries (org_id, account_id, kind, cents, category_id, cost_center_id, counterparty, case_id,
                               occurred_on, competence_on, source, by_one)
      values (r.org_id, credit.account_id, 'income', v_rest, v_cost_category, v_center, v_name, r.case_id, v_today,
              date_trunc('month', v_today)::date, 'one', true);
    end if;
  end if;

  update fin.releases set kept_at = now(), entry_id = v_income where id = r.id;
  perform private.finance_account_refresh(credit.account_id);
  perform private.finance_apart_sync(r.org_id);
end
$$;
