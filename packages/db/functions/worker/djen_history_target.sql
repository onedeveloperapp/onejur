-- What reading a lawsuit's history in the DJEN reads (parity TB-030): its number and since when, for a reading asked.
create or replace function worker.djen_history_target(p_lawsuit uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', l.org_id, 'cnj', l.cnj,
    'since', (private.brasilia_today()
              - make_interval(months => coalesce(((select private.knobs()) ->> 'djen_history_months')::int, 12)))::date)
  from lawsuits.lawsuits l
  where l.id = p_lawsuit and l.history_state = 'asked' and l.cnj is not null
$$;
