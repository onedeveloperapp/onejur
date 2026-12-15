-- Who enters in the books writes a bill to pay or to receive by hand (FI-023, FI-024, FI-028): from its document (read
-- by OneJur, each field the person checks), from its typed line (checked by the rule in the browser) or typed. In cents,
-- the due day and the month of the competence (the due day's, by default), the category of the way's sort, the cost
-- center, the case, the client a bill to receive reminds, who and what, the typed line and the barcode, the document.
-- A new bill may repeat monthly (repeat, up to 120): each month its own bill, numbered (2 de 6), the document kept with
-- the first. A bill is edited only while it is open and nothing of it was paid. What is wrong is said by the field
-- (private.finance_bill_problem). On the record; what waits of each bill written. Answers the bills.
create or replace function api.fin_bill_save(p_id uuid, p_fields jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_direction text := nullif(btrim(coalesce(p_fields ->> 'direction', '')), '');
  v_counterparty text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'counterparty', ''), '\s+', ' ', 'g')), '');
  v_description text := nullif(btrim(regexp_replace(coalesce(p_fields ->> 'description', ''), '\s+', ' ', 'g')), '');
  v_line text := nullif(regexp_replace(coalesce(p_fields ->> 'typed_line', ''), '[^0-9]', '', 'g'), '');
  v_barcode text := nullif(regexp_replace(coalesce(p_fields ->> 'barcode', ''), '[^0-9]', '', 'g'), '');
  v_category uuid;
  v_center uuid;
  v_case uuid;
  v_person uuid;
  v_file uuid;
  v_due date;
  v_competence date;
  v_cents bigint;
  v_repeat int;
  problem text;
  b fin.bills;
  v_id uuid;
  v_ids uuid[] := '{}';
  i int;
begin
  begin
    v_category := nullif(p_fields ->> 'category_id', '')::uuid;
    v_center := nullif(p_fields ->> 'cost_center_id', '')::uuid;
    v_case := nullif(p_fields ->> 'case_id', '')::uuid;
    v_person := nullif(p_fields ->> 'person_id', '')::uuid;
    v_file := nullif(p_fields ->> 'file_id', '')::uuid;
    v_due := nullif(p_fields ->> 'due_on', '')::date;
    v_competence := date_trunc('month', coalesce(nullif(p_fields ->> 'competence_on', '')::date, v_due))::date;
    v_repeat := coalesce(nullif(p_fields ->> 'repeat', '')::int, 1);
  exception when others then
    raise exception 'fields' using errcode = '22023';
  end;
  if coalesce(p_fields ->> 'cents', '') !~ '^[0-9]{1,13}$' then
    raise exception 'cents' using errcode = '22023';
  end if;
  v_cents := (p_fields ->> 'cents')::bigint;
  if v_repeat not between 1 and 120 then
    raise exception 'repeat' using errcode = '22023';
  end if;
  problem := private.finance_bill_problem(firm, v_direction, v_cents, v_due, v_category, v_center, v_case, v_person,
                                          v_line, v_barcode, v_file, v_counterparty, v_description);
  if problem is not null then
    raise exception '%', problem using errcode = '22023';
  end if;
  if v_direction = 'pay' and v_person is not null then
    raise exception 'person' using errcode = '22023';
  end if;

  if p_id is not null then
    select * into b from fin.bills x where x.id = p_id and x.org_id = firm for update;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if b.status <> 'open' or b.paid_cents > 0
       or exists (select 1 from fin.bill_payments p where p.bill_id = b.id and p.undone_at is null) then
      raise exception 'bill_paid' using errcode = '22023';
    end if;
    update fin.bills
    set direction = v_direction, counterparty = v_counterparty, description = v_description, category_id = v_category,
        cost_center_id = v_center, case_id = v_case, person_id = v_person, cents = v_cents, due_on = v_due,
        competence_on = v_competence, typed_line = v_line, barcode = v_barcode,
        file_id = coalesce(v_file, file_id), updated_at = now()
    where id = b.id;
    perform private.finance_bill_attention(b.id);
    perform private.finance_person_overdue(b.id);
    perform private.record_audit('fin.bill_saved', firm, 'fin_bill', b.id::text,
      jsonb_build_object('direction', v_direction, 'edit', true));
    return jsonb_build_object('ids', jsonb_build_array(b.id));
  end if;

  for i in 1 .. v_repeat loop
    insert into fin.bills (org_id, direction, counterparty, description, category_id, cost_center_id, case_id, person_id,
                           cents, due_on, competence_on, typed_line, barcode, file_id, series_index, series_total,
                           source, created_by)
    values (firm, v_direction, v_counterparty, v_description, v_category, v_center, v_case, v_person, v_cents,
            (v_due + make_interval(months => i - 1))::date, (v_competence + make_interval(months => i - 1))::date,
            case when i = 1 then v_line end, case when i = 1 then v_barcode end, case when i = 1 then v_file end,
            case when v_repeat > 1 then i end, case when v_repeat > 1 then v_repeat end, 'manual', auth.uid())
    returning id into v_id;
    v_ids := v_ids || v_id;
    perform private.finance_bill_attention(v_id);
    perform private.finance_person_overdue(v_id);
  end loop;
  perform private.record_audit('fin.bill_saved', firm, 'fin_bill', v_ids[1]::text,
    jsonb_build_object('direction', v_direction, 'count', v_repeat, 'edit', false, 'document', v_file is not null));
  return jsonb_build_object('ids', to_jsonb(v_ids));
end
$$;
