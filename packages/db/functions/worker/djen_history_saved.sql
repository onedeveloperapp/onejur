-- What the DJEN published of a lawsuit, by its number (parity TB-030): each communication since the months of the
-- setting kept as a publication of the history, of that lawsuit, and every one read by OneJur (D31, the owner,
-- 2026-12-15: the whole twelve months, so the lawsuit's phase and what the court decided are known). The recent days of
-- the setting are read like any other publication; what already passed enters resolved (no acknowledgement owed, no
-- deadline nor hearing of it, nobody asked to triage it) and is read in the batch lane, where nobody waits. A failure is
-- kept to be asked again. Returns how many were new.
create or replace function worker.djen_history_saved(p_lawsuit uuid, p_items jsonb, p_failure text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  l lawsuits.lawsuits;
  item jsonb;
  v_day date;
  v_hash text;
  v_id uuid;
  v_new int := 0;
  v_since date;
  v_recent date := private.brasilia_today()
    - coalesce(((select private.knobs()) ->> 'djen_history_recent_days')::int, 15);
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.history_state = 'asked' for update;
  if not found then
    return 0;
  end if;
  if p_failure is not null then
    update lawsuits.lawsuits set history_state = 'failed', history_failure = left(p_failure, 40) where id = l.id;
    return 0;
  end if;
  v_since := (private.brasilia_today()
              - make_interval(months => coalesce(((select private.knobs()) ->> 'djen_history_months')::int, 12)))::date;
  for item in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_hash := btrim(coalesce(item ->> 'hash', ''));
    begin
      v_day := (item ->> 'availableOn')::date;
    exception when others then
      v_day := null;
    end;
    if char_length(v_hash) not between 4 and 200 or v_day is null or v_day < v_since
       or char_length(coalesce(item ->> 'text', '')) > 200000 then
      continue;
    end if;
    insert into lawsuits.publications as p (org_id, hash, court, cnj, available_on, kind, document_type, body, link,
      unit, class_name, active, parties, lawyers, origin, lawsuit_id, case_id, read_status, deadline_settled_at)
    values (l.org_id, v_hash, l.court, l.cnj, v_day, left(coalesce(nullif(btrim(item ->> 'kind'), ''), 'Comunicação'), 80),
      left(nullif(btrim(item ->> 'documentType'), ''), 120), coalesce(item ->> 'text', ''),
      left(nullif(btrim(item ->> 'link'), ''), 1000), left(nullif(btrim(item ->> 'unit'), ''), 300),
      left(nullif(btrim(item ->> 'className'), ''), 200), coalesce((item ->> 'active')::boolean, true),
      case when jsonb_typeof(item -> 'parties') = 'array' then item -> 'parties' else '[]'::jsonb end,
      case when jsonb_typeof(item -> 'lawyers') = 'array' then item -> 'lawyers' else '[]'::jsonb end,
      'history', l.id, l.case_id, 'waiting', case when v_day >= v_recent then null else now() end)
    on conflict (org_id, hash) do nothing
    returning p.id into v_id;
    if v_id is not null then
      v_new := v_new + 1;
      perform private.enqueue(case when v_day >= v_recent then 'lawsuits.publication_read'
                                   else 'lawsuits.history_publication_read' end, v_id::text, l.org_id);
    end if;
    v_id := null;
  end loop;
  update lawsuits.lawsuits set history_state = 'read', history_read_at = now(), history_count = v_new,
    history_failure = null
  where id = l.id;
  perform private.record_work('lawsuits.history_read', l.org_id, l.case_id, 'lawsuit', l.id::text);
  perform private.enqueue('cases.state', l.case_id::text, l.org_id);
  return v_new;
end
$$;
