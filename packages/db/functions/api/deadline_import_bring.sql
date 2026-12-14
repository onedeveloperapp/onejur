-- The open deadlines of the previous system brought (parity TB-044): each line of the spreadsheet as the import's rule
-- decided it over what the firm had, in this same transaction (casos/views/deadline-import.ts, its version in
-- p_rule), checked here only for its shape and its firm.
--
--   queued   a deadline of its lawsuit (origin import) that keeps the previous system's day: counted by the rule from
--            its start where the act's term is known, else a deadline of the previous system, never counted, to be
--            confirmed on its own day; never confirmed by OneJur alone (worker.deadline_counted). One a business day
--            near another of its lawsuit, told in other words, says which it may repeat.
--   already  the deadline that already holds it (of the firm, or written by an earlier line of the same spreadsheet).
--   past     its day passed in the previous system: kept apart, never an open deadline.
--   refused  with its code.
--
-- One batch (kind deadlines), done at once, its lines counted to who brought it; one record on the trail. At most a
-- thousand lines a call. Returns the batch and how many lines came to each outcome.
create or replace function api.deadline_import_bring(p_source text, p_file text, p_rule text, p_lines jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid;
  v_source text := nullif(left(btrim(coalesce(p_source, '')), 60), '');
  v_file text := nullif(left(btrim(coalesce(p_file, '')), 200), '');
  v_today date := private.brasilia_today();
  v_batch uuid;
  x jsonb;
  v_line int;
  v_outcome text;
  v_code text;
  v_cnj text;
  v_title text;
  v_due date;
  v_start date;
  v_act text;
  v_days int;
  v_counting text;
  v_repeats uuid;
  v_holds uuid;
  v_deadline uuid;
  l lawsuits.lawsuits;
  v_counts jsonb;
begin
  perform private.import_batch_writer(null);
  v_firm := private.firm();
  if p_rule is null or p_rule !~ '^[a-z][a-z0-9-]{1,30}$' then
    raise exception 'rows_invalid' using errcode = '22023';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'batch_empty' using errcode = '22023';
  end if;
  if jsonb_array_length(p_lines) > 1000 then
    raise exception 'batch_too_large' using errcode = '22023', detail = '1000';
  end if;
  insert into ops.import_batches (org_id, kind, state, source, file_name, rows_total, rule, created_by, committed_at,
                                  done_at)
  values (v_firm, 'deadlines', 'done', v_source, v_file, jsonb_array_length(p_lines), p_rule, auth.uid(), now(), now())
  returning id into v_batch;

  for x in select e.value from jsonb_array_elements(p_lines) with ordinality e(value, n) order by e.n loop
    -- The shape of a decided line: anything else is no line the rule wrote.
    if jsonb_typeof(x) <> 'object' or jsonb_typeof(x -> 'line') <> 'number'
       or coalesce(x ->> 'outcome', '') not in ('queued', 'already', 'past', 'refused')
       or (x ->> 'code' is not null and x ->> 'code' !~ '^[a-z_]{2,40}$')
       or ((x ->> 'outcome' = 'refused') <> (x ->> 'code' is not null))
       or (x ->> 'cnj' is not null and x ->> 'cnj' !~ '^[0-9]{20}$')
       or (x ->> 'outcome' <> 'refused' and x ->> 'cnj' is null)
       or octet_length(x::text) > 4000 then
      raise exception 'rows_invalid' using errcode = '22023';
    end if;
    begin
      v_line := (x ->> 'line')::int;
      v_due := case when x ->> 'due_on' ~ '^\d{4}-\d{2}-\d{2}$' then (x ->> 'due_on')::date end;
      v_start := case when x ->> 'starts_on' ~ '^\d{4}-\d{2}-\d{2}$' then (x ->> 'starts_on')::date end;
      v_repeats := nullif(x ->> 'repeats', '')::uuid;
      v_holds := nullif(x ->> 'holds', '')::uuid;
    exception when others then
      raise exception 'rows_invalid' using errcode = '22023';
    end;
    if v_line is null or v_line not between 1 and 2000000 then
      raise exception 'rows_invalid' using errcode = '22023';
    end if;
    v_outcome := x ->> 'outcome';
    v_code := x ->> 'code';
    v_cnj := x ->> 'cnj';
    v_title := nullif(btrim(regexp_replace(coalesce(x ->> 'title', ''), '\s+', ' ', 'g')), '');
    v_act := nullif(x ->> 'act', '');
    v_deadline := null;
    l := null;

    if v_outcome in ('queued', 'already') then
      select * into l from lawsuits.lawsuits y
      where y.id = nullif(x ->> 'lawsuit', '')::uuid and y.org_id = v_firm and y.cnj = v_cnj and y.status <> 'planned';
      if l.id is null then
        raise exception 'rows_invalid' using errcode = '22023';
      end if;
    end if;

    if v_outcome = 'queued' then
      if v_title is null or char_length(v_title) not between 2 and 160 or v_due is null
         or v_due not between greatest(v_today, date '2019-01-01') and date '2100-12-31'
         or (v_start is not null and (v_start > v_due or v_start < date '2019-01-01'))
         or (v_act is not null and not exists (select 1 from ref.deadline_acts a where a.slug = v_act and a.active))
         or (v_repeats is not null and not exists (
               select 1 from lawsuits.deadlines t
               where t.id = v_repeats and t.org_id = v_firm and t.lawsuit_id = l.id
                 and t.status in ('counting', 'to_confirm', 'open', 'review'))) then
        raise exception 'rows_invalid' using errcode = '22023';
      end if;
      if jsonb_typeof(x -> 'count') = 'object' then
        -- Counted by the rule from the day it started, by the term of the act its words name.
        v_days := (x -> 'count' ->> 'days')::int;
        v_counting := x -> 'count' ->> 'counting';
        if v_start is null or v_act is null or v_days is null or v_days not between 1 and 365
           or coalesce(v_counting, '') not in ('business', 'calendar') then
          raise exception 'rows_invalid' using errcode = '22023';
        end if;
        insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, act, title, days, counting, trigger, start_on,
                                        origin, status, previous_due_on, may_repeat, created_by)
        values (v_firm, l.id, l.case_id, v_act, v_title, v_days, v_counting, 'day', v_start, 'import', 'counting', v_due,
                v_repeats, auth.uid())
        returning id into v_deadline;
        perform private.enqueue('lawsuits.deadline_count', v_deadline::text, v_firm);
      else
        -- No start, or no act of a known term: the previous system's own day, to be confirmed as it is.
        insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, act, title, days, trigger, start_on, origin, status,
                                        due_on, previous_due_on, may_repeat, created_by)
        values (v_firm, l.id, l.case_id, v_act, v_title, null, 'previous_system', coalesce(v_start, v_due), 'import',
                'to_confirm', v_due, v_due, v_repeats, auth.uid())
        returning id into v_deadline;
      end if;
      perform private.deadline_lines(v_deadline);
      perform private.record_event('case', l.case_id::text, v_firm, 'case.deadline_brought',
        jsonb_build_object('act', v_act, 'counted', jsonb_typeof(x -> 'count') = 'object'));
    elsif v_outcome = 'already' then
      if v_holds is not null then
        select t.id into v_deadline from lawsuits.deadlines t
        where t.id = v_holds and t.org_id = v_firm and t.lawsuit_id = l.id;
      elsif jsonb_typeof(x -> 'same_line') = 'number' then
        -- The same deadline as an earlier line of this spreadsheet: the deadline that line wrote or found.
        select r.deadline_id into v_deadline from ops.import_rows r
        where r.batch_id = v_batch and r.line = (x ->> 'same_line')::int and r.outcome in ('queued', 'already');
      end if;
      if v_deadline is null then
        raise exception 'rows_invalid' using errcode = '22023';
      end if;
    end if;

    insert into ops.import_rows (batch_id, org_id, line, data, outcome, code, case_id, deadline_id, decided_at)
    values (v_batch, v_firm, v_line,
            jsonb_strip_nulls(jsonb_build_object(
              'cnj', coalesce(v_cnj, left(nullif(btrim(coalesce(x ->> 'cnj_text', '')), ''), 40)),
              'title', left(v_title, 200), 'due_on', v_due, 'starts_on', v_start,
              'responsible', left(nullif(btrim(coalesce(x ->> 'responsible', '')), ''), 120),
              'act', v_act, 'repeats', v_repeats)),
            v_outcome, v_code, l.case_id, v_deadline, now())
    on conflict (batch_id, line) do nothing;
    if not found then
      raise exception 'rows_invalid' using errcode = '22023';
    end if;
  end loop;

  v_counts := private.deadline_import_counts(v_batch);
  update ops.import_batches
  set rows_ok = (v_counts ->> 'queued')::int + (v_counts ->> 'already')::int,
      rows_failed = (v_counts ->> 'past')::int + (v_counts ->> 'refused')::int, updated_at = now()
  where id = v_batch;
  perform private.record_audit('lawsuits.deadlines_brought', v_firm, 'import_batch', v_batch::text,
    jsonb_build_object('rule', p_rule, 'lines', (v_counts ->> 'lines')::int, 'queued', (v_counts ->> 'queued')::int,
                       'already', (v_counts ->> 'already')::int, 'past', (v_counts ->> 'past')::int,
                       'refused', (v_counts ->> 'refused')::int));
  return jsonb_build_object('batch', v_batch, 'counts', v_counts);
end
$$;
