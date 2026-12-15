-- Who enters in the books renegotiates what is still owed of a bill in parts (FI-028): two to 120, each with its value
-- and its due day, adding up to the whole rest; the bill is kept as renegotiated with the reason, nothing deleted, and
-- each part becomes its own bill (2 de 6) of the same way, who, what, category, center, case and client, telling which
-- bill it came from. On the record; what waits of each written. Answers the new bills.
create or replace function api.fin_bill_renegotiate(p_bill uuid, p_parts jsonb, p_reason text) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_reason text := nullif(btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g')), '');
  b fin.bills;
  x jsonb;
  v_total int;
  v_sum bigint := 0;
  v_due date;
  v_cents bigint;
  v_id uuid;
  v_ids uuid[] := '{}';
  i int := 0;
begin
  if v_reason is null or char_length(v_reason) not between 3 and 300 then
    raise exception 'reason' using errcode = '22023';
  end if;
  select * into b from fin.bills y where y.id = p_bill and y.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if b.status <> 'open' then
    raise exception 'bill_not_open' using errcode = '22023';
  end if;
  if jsonb_typeof(p_parts) is distinct from 'array' or jsonb_array_length(p_parts) not between 2 and 120 then
    raise exception 'parts' using errcode = '22023';
  end if;
  v_total := jsonb_array_length(p_parts);
  for x in select * from jsonb_array_elements(p_parts) loop
    if coalesce(x ->> 'cents', '') !~ '^[0-9]{1,13}$' or coalesce(x ->> 'due_on', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'parts' using errcode = '22023';
    end if;
    v_sum := v_sum + (x ->> 'cents')::bigint;
  end loop;
  if v_sum <> b.cents - b.paid_cents then
    raise exception 'parts_sum' using errcode = '22023';
  end if;
  update fin.bills
  set status = 'renegotiated', closed_at = now(), closed_by = auth.uid(), closed_reason = v_reason, updated_at = now()
  where id = b.id;
  for x in select * from jsonb_array_elements(p_parts) loop
    i := i + 1;
    begin
      v_due := (x ->> 'due_on')::date;
    exception when others then
      raise exception 'parts' using errcode = '22023';
    end;
    v_cents := (x ->> 'cents')::bigint;
    if v_cents <= 0 or v_due < date '2000-01-01' or v_due > private.brasilia_today() + 3660 then
      raise exception 'parts' using errcode = '22023';
    end if;
    insert into fin.bills (org_id, direction, counterparty, description, category_id, cost_center_id, case_id,
                           person_id, cents, due_on, competence_on, series_index, series_total, renegotiated_from,
                           pay_link, source, created_by)
    values (firm, b.direction, b.counterparty, b.description, b.category_id, b.cost_center_id, b.case_id, b.person_id,
            v_cents, v_due, date_trunc('month', v_due)::date, i, v_total, b.id, b.pay_link, 'renegotiation',
            auth.uid())
    returning id into v_id;
    v_ids := v_ids || v_id;
    perform private.finance_bill_attention(v_id);
  end loop;
  perform private.finance_bill_recompute(b.id);
  perform private.record_audit('fin.bill_renegotiated', firm, 'fin_bill', b.id::text,
    jsonb_build_object('parts', v_total, 'cents', v_sum));
  return jsonb_build_object('ids', to_jsonb(v_ids));
end
$$;
