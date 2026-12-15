-- The cases of a batch are opened, a few lines a call (parity CA-086, CA-087, CA-088): each line's lawsuit becomes a
-- case of the firm (origin import), in court or ended as the old system said, for the person it names (a CPF the
-- firm already has is that person; a client with no CPF the batch already brought is the same person), of the area
-- the line goes to, with the lawsuit's number, court, unit and class. A number the firm already has is never opened
-- again: the line says it found it. A line that cannot be written is refused with its code and the others go on, as
-- is a line the screen already read as one that does not go (its reason comes with it).
-- On each case's timeline that it came from an import; one record on the trail when the batch is done. A lawsuit in
-- course has its history in the DJEN asked by OneJur at once, read whole (D31, the owner, 2026-12-15); an ended one
-- waits for a lawyer to ask it. The person calls again until it is done. Returns whether it is done and how the lines
-- stand.
create or replace function api.import_commit(p_batch uuid)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  b ops.import_batches := private.import_batch_writer(p_batch);
  v_per int := coalesce(((select private.knobs()) -> 'import' ->> 'rows_per_call')::int, 200);
  v_test boolean;
  v_number int;
  r ops.import_rows;
  d jsonb;
  v_cnj text;
  v_court text;
  v_area uuid;
  v_module text;
  v_name text;
  v_cpf text;
  v_person uuid;
  v_new boolean;
  v_case uuid;
  v_closed boolean;
  v_filed date;
  v_code text;
  v_left int;
  v_lawsuit uuid;
begin
  if b.state not in ('received', 'applying') then
    raise exception 'batch_not_open' using errcode = '22023';
  end if;
  if b.state = 'received' then
    if (select count(*) from ops.import_rows x where x.batch_id = b.id) < b.rows_total then
      raise exception 'batch_incomplete' using errcode = '22023';
    end if;
    update ops.import_batches set state = 'applying', committed_at = now(), updated_at = now() where id = b.id;
  end if;
  v_test := exists (select 1 from core.firm_entitlements e where e.org_id = b.org_id and e.test_since is not null);
  -- The firm's row holds the numbering: two imports at once take numbers one after the other.
  perform 1 from core.firms f where f.id = b.org_id for update;
  select coalesce(max(c.number), 0) into v_number from cases.cases c where c.org_id = b.org_id;

  for r in
    select * from ops.import_rows x where x.batch_id = b.id and x.outcome = 'pending' order by x.line limit v_per
  loop
    d := r.data;
    v_code := null;
    v_cnj := regexp_replace(coalesce(d ->> 'cnj', ''), '[^0-9]', '', 'g');
    v_name := nullif(regexp_replace(btrim(coalesce(d ->> 'client_name', '')), '\s+', ' ', 'g'), '');
    v_cpf := nullif(regexp_replace(coalesce(d ->> 'cpf', ''), '[^0-9]', '', 'g'), '');
    v_area := null;
    v_court := null;
    -- A line the screen already read as one that does not go (no number, a number Excel cut, a number repeated in
    -- the file) comes with its reason, and is kept as refused with it: the batch counts every line of the file.
    if d ->> 'refused' in ('missing_cnj', 'imprecise_cnj', 'invalid_cnj', 'court_not_known', 'missing_client',
                           'duplicate') then
      v_code := d ->> 'refused';
    elsif not private.cnj_ok(v_cnj) then
      v_code := 'invalid_cnj';
    else
      select c.acronym into v_court from ref.courts c
      where c.cnj_segment = substr(v_cnj, 14, 1) and c.cnj_code = substr(v_cnj, 15, 2);
      if v_court is null then
        v_code := 'court_not_known';
      end if;
    end if;
    if v_code is null then
      select l.case_id into v_case from lawsuits.lawsuits l where l.org_id = b.org_id and l.cnj = v_cnj;
      if found then
        update ops.import_rows set outcome = 'exists', case_id = v_case, decided_at = now()
          where batch_id = b.id and line = r.line;
        continue;
      end if;
    end if;
    if v_code is null and (v_name is null or char_length(v_name) not between 3 and 160) then
      v_code := 'missing_client';
    end if;
    if v_code is null and v_cpf is not null and not private.cpf_ok(v_cpf) then
      v_cpf := null;
    end if;
    if v_code is null then
      begin
        v_area := nullif(d ->> 'area_id', '')::uuid;
      exception when others then
        v_area := null;
      end;
      select l.module_key into v_module
      from core.firm_areas a left join ref.law_areas l on l.key = a.law_area
      where a.id = v_area and a.org_id = b.org_id and a.removed_at is null;
      if not found then
        v_code := 'area_missing';
      elsif v_module is not null and not exists (
        select 1 from core.firm_modules m where m.org_id = b.org_id and m.module_key = v_module) then
        v_code := 'area_missing';
      end if;
    end if;
    if v_code is null then
      begin
        v_filed := nullif(d ->> 'filed_on', '')::date;
      exception when others then
        v_filed := null;
      end;
      if v_filed is not null and (v_filed > current_date or v_filed < date '1900-01-01') then
        v_filed := null;
      end if;
      v_closed := coalesce((d ->> 'closed')::boolean, false);
      -- The person: by the CPF the firm has; else the one this batch already brought by the same name with no CPF.
      v_person := null;
      v_new := false;
      if v_cpf is not null then
        select p.id into v_person from core.people p where p.org_id = b.org_id and p.cpf = v_cpf;
      else
        select x.person_id into v_person from ops.import_rows x join core.people p on p.id = x.person_id
        where x.batch_id = b.id and x.person_created and p.cpf is null and lower(p.full_name) = lower(v_name)
        limit 1;
      end if;
      if v_person is null then
        v_person := private.person_take(b.org_id, jsonb_build_object('full_name', v_name, 'cpf', v_cpf), '{}'::jsonb);
        v_new := true;
      end if;
      v_number := v_number + 1;
      insert into cases.cases (org_id, number, area_id, module_key, case_type, origin, stage, responsible_id, note,
                               close_reason, is_test, opened_by)
      values (b.org_id, v_number, v_area, v_module,
              nullif(left(regexp_replace(btrim(coalesce(d ->> 'class_name', '')), '[[:cntrl:]]', ' ', 'g'), 80), ''),
              'import', case when v_closed then 'closed' else 'filed' end, auth.uid(),
              nullif(left(btrim(coalesce(d ->> 'summary', '')), 2000), ''),
              case when v_closed then 'Encerrado no sistema anterior, como diz a planilha importada.' end,
              v_test, auth.uid())
      returning id into v_case;
      insert into cases.parties (case_id, org_id, person_id, role, added_by)
      values (v_case, b.org_id, v_person, 'author', auth.uid());
      update core.people set funnel_stage = 'client', funnel_since = now(), updated_at = now()
        where id = v_person and funnel_stage <> 'client';
      insert into lawsuits.lawsuits (org_id, case_id, cnj, court, kind, unit, comarca, class_name, filed_on, origin,
                                     created_by)
      values (b.org_id, v_case, v_cnj, v_court,
              case when d ->> 'kind' in ('juizado', 'comum') then d ->> 'kind' end,
              nullif(left(btrim(coalesce(d ->> 'unit', '')), 200), ''),
              nullif(left(btrim(coalesce(d ->> 'comarca', '')), 120), ''),
              nullif(left(regexp_replace(btrim(coalesce(d ->> 'class_name', '')), '[[:cntrl:]]', ' ', 'g'), 80), ''),
              v_filed, 'import', auth.uid())
      returning id into v_lawsuit;
      if not v_closed then
        update lawsuits.lawsuits set history_state = 'asked', history_asked_at = now() where id = v_lawsuit;
        perform private.enqueue('lawsuits.djen_history', v_lawsuit::text, b.org_id);
      end if;
      perform private.record_event('case', v_case::text, b.org_id, 'case.imported',
        jsonb_build_object('batch', b.id, 'line', r.line));
      perform private.enqueue('cases.state', v_case::text, b.org_id);
      update ops.import_rows set outcome = 'created', case_id = v_case, person_id = v_person, person_created = v_new,
                                 decided_at = now()
        where batch_id = b.id and line = r.line;
    else
      update ops.import_rows set outcome = 'refused', code = v_code, decided_at = now()
        where batch_id = b.id and line = r.line;
    end if;
  end loop;

  select count(*) into v_left from ops.import_rows x where x.batch_id = b.id and x.outcome = 'pending';
  if v_left = 0 then
    -- Done: of each line, only the number stays (a line refused is told by it); the client's data goes.
    update ops.import_rows set data = jsonb_build_object('cnj', data ->> 'cnj') where batch_id = b.id;
    update ops.import_batches set state = 'done', done_at = now(), updated_at = now() where id = b.id;
    perform private.attention_close('cases.import_half', b.org_id, 'import_batch', b.id::text);
    perform private.record_audit('cases.import_written', b.org_id, 'import_batch', b.id::text,
      private.import_counts(b.id));
  else
    update ops.import_batches set updated_at = now() where id = b.id;
    perform private.attention_open('cases.import_half', b.org_id, 'import_batch', b.id::text, null, b.created_by);
  end if;
  return jsonb_build_object('done', v_left = 0, 'counts', private.import_counts(b.id));
end
$$;
