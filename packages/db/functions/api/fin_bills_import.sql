-- Who enters in the books brings the open bills of the system the firm used before (FI-031), read in the browser and
-- never uploaded: a batch (kind bills) per file, its lines sent in calls of at most 500, each line as the browser's
-- reader decided it (legacy-bills: its way, who, what, value, due day, month, category by name, the lawsuit's number,
-- a typed line that checks, the key that tells it apart in the file) or refused with its problem. Each line opens one
-- bill, or none when its key opened one before (exists: the same file twice opens nothing twice): the category by its
-- exact name among the firm's of the way's sort, else "Outras" of the way; the case by the lawsuit's number. At most
-- 20,000 lines a batch. On the record with the counts. Answers the batch and what each outcome counted in this call.
create or replace function api.fin_bills_import(p_batch uuid, p_file text, p_lines jsonb) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('operate');
  v_file text := nullif(left(btrim(coalesce(p_file, '')), 200), '');
  v_batch uuid := p_batch;
  v_most int := coalesce(((select private.knobs()) -> 'finance_bills' ->> 'import_lines_most')::int, 20000);
  x jsonb;
  v_line int;
  v_direction text;
  v_cents bigint;
  v_due date;
  v_competence date;
  v_counterparty text;
  v_description text;
  v_category uuid;
  v_case uuid;
  v_bill uuid;
  v_outcome text;
  v_created int := 0;
  v_exists int := 0;
  v_refused int := 0;
begin
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'batch_empty' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) > 500 then
    raise exception 'batch_too_large' using errcode = '22023';
  end if;
  if v_batch is null then
    insert into ops.import_batches (org_id, kind, state, source, file_name, rows_total, created_by, committed_at,
                                    done_at)
    values (firm, 'bills', 'done', 'sistema anterior', v_file, 0, auth.uid(), now(), now())
    returning id into v_batch;
  elsif not exists (select 1 from ops.import_batches y where y.id = v_batch and y.org_id = firm and y.kind = 'bills'
                    and y.state = 'done' and y.created_by = auth.uid()) then
    raise exception 'batch_not_found' using errcode = 'P0002';
  end if;
  if (select y.rows_total from ops.import_batches y where y.id = v_batch) + jsonb_array_length(p_lines) > v_most then
    raise exception 'batch_too_large' using errcode = '22023';
  end if;

  for x in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(x) <> 'object' or jsonb_typeof(x -> 'line') <> 'number' or octet_length(x::text) > 2000 then
      raise exception 'rows_invalid' using errcode = '22023';
    end if;
    v_line := (x ->> 'line')::int;
    if v_line is null or v_line not between 1 and 2000000 then
      raise exception 'rows_invalid' using errcode = '22023';
    end if;
    v_bill := null;
    if x ->> 'problem' is not null then
      if x ->> 'problem' !~ '^[a-z_]{2,40}$' then
        raise exception 'rows_invalid' using errcode = '22023';
      end if;
      insert into ops.import_rows (batch_id, org_id, line, data, outcome, code, decided_at)
      values (v_batch, firm, v_line, '{}'::jsonb, 'refused', x ->> 'problem', now());
      v_refused := v_refused + 1;
      continue;
    end if;
    if coalesce(x ->> 'key', '') !~ '^l:[0-9a-f]{48}$' or coalesce(x ->> 'cents', '') !~ '^[0-9]{1,13}$'
       or coalesce(x ->> 'due_on', '') !~ '^\d{4}-\d{2}-\d{2}$'
       or coalesce(x ->> 'competence_on', '') !~ '^\d{4}-\d{2}-\d{2}$'
       or (x ->> 'cnj' is not null and x ->> 'cnj' !~ '^[0-9]{20}$')
       or (x ->> 'typed_line' is not null and x ->> 'typed_line' !~ '^[0-9]{47,48}$') then
      raise exception 'rows_invalid' using errcode = '22023';
    end if;
    v_direction := x ->> 'direction';
    v_cents := (x ->> 'cents')::bigint;
    begin
      v_due := (x ->> 'due_on')::date;
      v_competence := date_trunc('month', (x ->> 'competence_on')::date)::date;
    exception when others then
      raise exception 'rows_invalid' using errcode = '22023';
    end;
    v_counterparty := nullif(left(btrim(regexp_replace(coalesce(x ->> 'counterparty', ''), '\s+', ' ', 'g')), 120), '');
    v_description := nullif(left(btrim(regexp_replace(coalesce(x ->> 'description', ''), '\s+', ' ', 'g')), 300), '');
    select c.id into v_category from fin.categories c
    where c.org_id = firm and c.archived_at is null and lower(c.name) = lower(btrim(coalesce(x ->> 'category', '')))
      and c.kind = any (case when v_direction = 'pay' then array['expense', 'partner_out']
                             else array['income', 'partner_in'] end)
    order by c.position limit 1;
    if v_category is null then
      select c.id into v_category from fin.categories c
      where c.org_id = firm and c.archived_at is null
        and c.code = case when v_direction = 'pay' then 'despesa.outras' else 'receita.outras' end;
    end if;
    select l.case_id into v_case from lawsuits.lawsuits l where l.org_id = firm and l.cnj = x ->> 'cnj';
    if private.finance_bill_problem(firm, v_direction, v_cents, v_due, v_category, null, v_case, null,
                                    x ->> 'typed_line', null, null, v_counterparty, v_description) is not null then
      raise exception 'rows_invalid' using errcode = '22023';
    end if;
    insert into fin.bills (org_id, direction, counterparty, description, category_id, case_id, cents, due_on,
                           competence_on, typed_line, import_id, origin_key, source, created_by)
    values (firm, v_direction, v_counterparty, v_description, v_category, v_case, v_cents, v_due, v_competence,
            x ->> 'typed_line', v_batch, 'import:' || substr(x ->> 'key', 3), 'import', auth.uid())
    on conflict (org_id, origin_key) where origin_key is not null do nothing
    returning id into v_bill;
    if v_bill is null then
      select b.id into v_bill from fin.bills b where b.org_id = firm and b.origin_key = 'import:' || substr(x ->> 'key', 3);
      v_outcome := 'exists';
      v_exists := v_exists + 1;
    else
      v_outcome := 'created';
      v_created := v_created + 1;
      perform private.finance_bill_attention(v_bill);
      perform private.finance_person_overdue(v_bill);
    end if;
    insert into ops.import_rows (batch_id, org_id, line, data, outcome, bill_id, case_id, decided_at)
    values (v_batch, firm, v_line, '{}'::jsonb, v_outcome, v_bill, v_case, now());
  end loop;

  update ops.import_batches
  set rows_total = rows_total + jsonb_array_length(p_lines), rows_ok = rows_ok + v_created,
      rows_failed = rows_failed + v_refused, updated_at = now()
  where id = v_batch;
  perform private.record_audit('fin.bills_imported', firm, 'import_batch', v_batch::text,
    jsonb_build_object('created', v_created, 'exists', v_exists, 'refused', v_refused));
  return jsonb_build_object('batch', v_batch, 'created', v_created, 'exists', v_exists, 'refused', v_refused);
end
$$;
