-- Anybody of the firm who works on a case records a cost of it (FI-049, FI-050): what it was, how much, when, who paid it
-- (the firm or the client) and who owes it back to the firm (the client or the defendant), with the receipt the person
-- sent (read by OneJur to fill the form, kept with the cost). A cost the firm paid and the client owes back is, where the
-- books are open, a bill to receive of the reimbursement, due in thirty days, in "Reembolso de custas pelo cliente"
-- (cost:<cost>), which the screen of who only reads costs never shows as the firm's money. With the second factor, never
-- in a support visit. Answers the cost.
create or replace function api.fin_case_cost_save(p_case uuid, p_fields jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('costs', false);
  c cases.cases;
  v_what text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'description', ''), '\s+', ' ', 'g')), '');
  v_paid text := nullif(p_fields ->> 'paid_by', '');
  v_owed text := nullif(p_fields ->> 'owed_by', '');
  v_cents bigint;
  v_day date;
  v_file uuid;
  v_id uuid;
  v_bill uuid;
  v_client record;
  v_center uuid;
  v_today date := private.brasilia_today();
begin
  select * into c from cases.cases x where x.id = p_case and x.org_id = firm;
  if not found then
    raise exception 'case_not_found' using errcode = 'P0002';
  end if;
  if v_what is null or char_length(v_what) not between 2 and 200 then
    raise exception 'description' using errcode = '22023';
  end if;
  if coalesce(p_fields ->> 'cents', '') !~ '^[0-9]{1,13}$' or (p_fields ->> 'cents')::bigint = 0 then
    raise exception 'cents' using errcode = '22023';
  end if;
  v_cents := (p_fields ->> 'cents')::bigint;
  begin
    v_day := (p_fields ->> 'spent_on')::date;
    v_file := nullif(p_fields ->> 'file_id', '')::uuid;
  exception when others then
    raise exception 'spent_on' using errcode = '22023';
  end;
  if v_day is null or v_day > v_today or v_day < v_today - 3650 then
    raise exception 'spent_on' using errcode = '22023';
  end if;
  if v_paid is null or v_paid not in ('firm', 'client') then
    raise exception 'paid_by' using errcode = '22023';
  end if;
  if v_owed is not null and (v_paid <> 'firm' or v_owed not in ('client', 're')) then
    raise exception 'owed_by' using errcode = '22023';
  end if;
  if v_file is not null and not exists (
    select 1 from docs.files f where f.id = v_file and f.org_id = firm and f.deleted_at is null) then
    raise exception 'file' using errcode = '22023';
  end if;
  insert into fin.case_costs (org_id, case_id, description, cents, spent_on, paid_by, owed_by, file_id, created_by)
  values (firm, c.id, v_what, v_cents, v_day, v_paid, v_owed, v_file, auth.uid())
  returning id into v_id;
  if v_owed = 'client' and private.finance_opened_on(firm) is not null then
    select * into v_client from private.finance_case_client(c.id);
    select x.id into v_center from fin.cost_centers x
    where x.org_id = firm and x.area_id = c.area_id and x.archived_at is null;
    insert into fin.bills (org_id, direction, counterparty, description, category_id, cost_center_id, case_id, person_id,
                           cents, due_on, competence_on, origin_key, source, by_one, created_by)
    values (firm, 'receive', left(v_client.name, 120), left(v_what, 300),
            private.finance_category(firm, 'receita.reembolso'), v_center, c.id, v_client.person_id, v_cents,
            v_today + 30, v_today, 'cost:' || v_id::text, 'cost', true, auth.uid())
    returning id into v_bill;
    update fin.case_costs set bill_id = v_bill where id = v_id;
    perform private.finance_bill_attention(v_bill);
  end if;
  perform private.record_audit('fin.case_cost_saved', firm, 'case', c.id::text,
    jsonb_build_object('cost', v_id, 'cents', v_cents, 'paid_by', v_paid, 'owed_by', v_owed, 'bill', v_bill));
  perform private.record_event('case', c.id::text, firm, 'case.cost_saved', jsonb_build_object('cost', v_id));
  return v_id;
end
$$;
