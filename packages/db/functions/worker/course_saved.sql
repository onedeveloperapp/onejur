-- What a reading of a lawsuit's course came to (parity TB-061): the lawsuit as the court shows it, and each movement once
-- by the source's own id, with the court's words (none for a lawsuit in secret); the next reading kept for its day. A
-- failure is tried again a week later, and after the failures of the setting a person is called. Returns how many
-- movements were new.
create or replace function worker.course_saved(p_lawsuit uuid, p_source text, p_read jsonb, p_failure text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l lawsuits.lawsuits;
  r lawsuits.course_reads;
  v_new int := 0;
  v_retries int := coalesce(((select private.knobs()) ->> 'course_retries')::int, 3);
  v_days int := coalesce(((select private.knobs()) ->> 'course_days')::int, 7);
  v_secret boolean := coalesce((p_read -> 'proceeding' ->> 'secret')::boolean, false);
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit for update;
  if not found then
    return 0;
  end if;
  insert into lawsuits.course_reads (lawsuit_id, org_id) values (l.id, l.org_id) on conflict (lawsuit_id) do nothing;
  select * into r from lawsuits.course_reads x where x.lawsuit_id = l.id for update;
  if p_failure is not null then
    update lawsuits.course_reads set source = coalesce(p_source, source), last_read_at = now(),
      failures = failures + 1, failure = left(p_failure, 40),
      next_at = case when p_failure = 'no_source' then now() + interval '30 days'
                     else private.course_next_at(p_source, 7) end
    where lawsuit_id = l.id returning * into r;
    if r.failures >= v_retries and p_failure <> 'no_source' then
      perform private.attention_open('lawsuits.course_stuck', l.org_id, 'lawsuit', l.id::text, l.case_id);
    end if;
    return 0;
  end if;
  update lawsuits.course_reads set source = p_source, last_read_at = now(), last_ok_at = now(), failures = 0,
    failure = null, found = coalesce((p_read ->> 'found')::boolean, false), secret = v_secret,
    unit = left(p_read -> 'proceeding' ->> 'unit', 300), class_name = left(p_read -> 'proceeding' ->> 'className', 200),
    status = left(p_read -> 'proceeding' ->> 'status', 120),
    final_on = case when (p_read -> 'proceeding' ->> 'finalOn') ~ '^\d{4}-\d{2}-\d{2}$'
                    then (p_read -> 'proceeding' ->> 'finalOn')::date end,
    next_at = private.course_next_at(p_source, v_days), asked_by = null
  where lawsuit_id = l.id;
  perform private.attention_close('lawsuits.course_stuck', l.org_id, 'lawsuit', l.id::text);
  if not v_secret and coalesce((p_read ->> 'found')::boolean, false) then
    insert into lawsuits.movements (org_id, lawsuit_id, case_id, source, source_id, at, title, detail, by_name)
    select l.org_id, l.id, l.case_id, p_source, left(m ->> 'id', 200), (m ->> 'at')::timestamptz,
           left(coalesce(nullif(btrim(m ->> 'title'), ''), 'Movimento'), 500), left(nullif(btrim(m ->> 'detail'), ''), 4000),
           left(nullif(btrim(m ->> 'by'), ''), 200)
    from jsonb_array_elements(coalesce(p_read -> 'movements', '[]'::jsonb)) m
    where nullif(m ->> 'id', '') is not null and (m ->> 'at') is not null
    on conflict (lawsuit_id, source, source_id) do nothing;
    get diagnostics v_new = row_count;
  end if;
  perform private.record_work('lawsuits.course_read', l.org_id, l.case_id, 'lawsuit', l.id::text);
  if v_new > 0 then
    perform private.enqueue('cases.state', l.case_id::text, l.org_id);
  end if;
  return v_new;
end
$$;
