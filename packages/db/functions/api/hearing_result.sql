-- What a hearing gave, said by a person (parity TB-049, TB-047, TB-052): held with a settlement (its value and the day
-- it is paid, which becomes a deadline of the act pagamento_acordo, confirmed as the firm lets), with none, with the
-- instruction set, with the sentence given there, or another outcome; or cancelled, with why. The client hears it by
-- the process notices, never the settlement's value.
create or replace function api.hearing_result(p_hearing uuid, p_input jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  h lawsuits.hearings;
  v_result text := nullif(p_input ->> 'result', '');
  v_note text := nullif(btrim(coalesce(p_input ->> 'note', '')), '');
  v_cents bigint := nullif(p_input ->> 'settlement_cents', '')::bigint;
  v_due date := nullif(p_input ->> 'settlement_due_on', '')::date;
  v_day date;
  v_deadline uuid;
begin
  select * into h from lawsuits.hearings x where x.id = p_hearing and x.org_id = firm for update;
  if not found then
    raise exception 'hearing_not_found' using errcode = 'P0002';
  end if;
  if h.status <> 'scheduled' then
    raise exception 'hearing_closed' using errcode = '22023';
  end if;
  if v_result = 'cancelada' then
    if v_note is null or char_length(v_note) not between 4 and 500 then
      raise exception 'cancel_reason' using errcode = '22023';
    end if;
    update lawsuits.hearings set status = 'cancelled', cancel_reason = v_note, reported_by = auth.uid(),
      reported_at = now(), updated_at = now() where id = h.id;
  else
    if v_result is null or v_result not in ('acordo', 'sem_acordo', 'instrucao', 'sentenca', 'outro') then
      raise exception 'hearing_result' using errcode = '22023';
    end if;
    if h.starts_at > now() then
      raise exception 'hearing_not_yet' using errcode = '22023';
    end if;
    v_day := (h.starts_at at time zone h.zone)::date;
    if v_result = 'acordo' and v_due is not null and v_due <= v_day then
      raise exception 'settlement_due' using errcode = '22023';
    end if;
    update lawsuits.hearings
    set status = 'held', result = v_result, result_note = left(v_note, 2000),
        settlement_cents = case when v_result = 'acordo' then v_cents end,
        settlement_due_on = case when v_result = 'acordo' then v_due end,
        reported_by = auth.uid(), reported_at = now(), updated_at = now()
    where id = h.id;
    if v_result = 'acordo' and v_due is not null then
      insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, act, title, days, counting, trigger, start_on, origin,
        created_by)
      select firm, h.lawsuit_id, h.case_id, a.slug, a.name, (v_due - v_day), 'calendar', 'day', v_day, 'hearing', auth.uid()
      from ref.deadline_acts a where a.slug = 'pagamento_acordo'
      returning id into v_deadline;
      -- The day agreed is the day: no rule counts it (a settlement's payment is no procedural term, the courts'
      -- recess never moves it). It is confirmed as any deadline is, by the firm or by OneJur.
      perform worker.deadline_counted(v_deadline, jsonb_build_object('rule', 'dia-do-acordo-v1', 'dueOn', v_due,
        'startsOn', v_day, 'skipped', '[]'::jsonb, 'assumptions', '[]'::jsonb), null, null);
    end if;
  end if;
  perform private.hearing_lines(h.id);
  -- A hearing held owes the case's fee per hearing, where the case has one (FI-045).
  if v_result is distinct from 'cancelada' then
    perform private.enqueue('fin.act_fee', 'hearing:' || h.id::text, firm);
  end if;
  perform private.record_audit('lawsuits.hearing_result', firm, 'hearing', h.id::text,
    jsonb_build_object('result', coalesce(v_result, 'cancelada')));
  perform private.record_event('case', h.case_id::text, firm, 'case.hearing_result',
    jsonb_build_object('result', coalesce(v_result, 'cancelada')));
end
$$;
