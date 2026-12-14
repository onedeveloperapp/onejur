-- A person writes a deadline of a lawsuit (parity TB-046): the act (its days and counting by default) or a title of
-- their own, the days, how they count, and the day the term runs from (a publication's day of availability, or a day
-- given); OneJur counts it by the rule and it waits for confirmation as the firm lets. Returns the deadline.
create or replace function api.deadline_save(p_lawsuit uuid, p_input jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
  a ref.deadline_acts;
  v_days int;
  v_counting text;
  v_trigger text := coalesce(p_input ->> 'trigger', 'day');
  v_start date;
  v_title text;
  v_pub uuid := nullif(p_input ->> 'publication', '')::uuid;
  v_id uuid;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  if nullif(p_input ->> 'act', '') is not null then
    select * into a from ref.deadline_acts x where x.slug = p_input ->> 'act' and x.active;
    if a.slug is null then
      raise exception 'act_unknown' using errcode = '22023';
    end if;
  end if;
  v_days := coalesce((p_input ->> 'days')::int, a.days);
  v_counting := coalesce(nullif(p_input ->> 'counting', ''), a.counting, 'business');
  v_title := coalesce(nullif(btrim(p_input ->> 'title'), ''), a.name);
  begin
    v_start := (p_input ->> 'start_on')::date;
  exception when others then
    raise exception 'start_day' using errcode = '22023';
  end;
  if v_pub is not null then
    select p.available_on into v_start from lawsuits.publications p
    where p.id = v_pub and p.org_id = firm and p.lawsuit_id = l.id;
    if v_start is null then
      raise exception 'publication_not_found' using errcode = 'P0002';
    end if;
    v_trigger := 'publication';
  end if;
  if v_start is null or v_trigger not in ('publication', 'day') then
    raise exception 'start_day' using errcode = '22023';
  end if;
  if v_days is null or v_days not between 1 and 365 then
    raise exception 'deadline_days' using errcode = '22023';
  end if;
  if v_counting not in ('business', 'calendar') then
    raise exception 'deadline_counting' using errcode = '22023';
  end if;
  if v_title is null or char_length(v_title) not between 2 and 160 then
    raise exception 'deadline_title' using errcode = '22023';
  end if;
  insert into lawsuits.deadlines (org_id, lawsuit_id, case_id, publication_id, act, title, days, counting, trigger,
    start_on, origin, created_by)
  values (firm, l.id, l.case_id, v_pub, a.slug, v_title, v_days, v_counting, v_trigger, v_start, 'person', auth.uid())
  returning id into v_id;
  if v_pub is not null then
    perform private.attention_close('lawsuits.publication_no_deadline', firm, 'publication', v_pub::text);
  end if;
  perform private.enqueue('lawsuits.deadline_count', v_id::text, firm);
  perform private.record_audit('lawsuits.deadline_saved', firm, 'deadline', v_id::text,
    jsonb_build_object('act', a.slug, 'days', v_days));
  perform private.record_event('case', l.case_id::text, firm, 'case.deadline_saved', jsonb_build_object('act', a.slug));
  return v_id;
end
$$;
