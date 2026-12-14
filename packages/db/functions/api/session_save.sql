-- A person registers a session of judgment of an appeal, as the exception to OneJur reading it from the pauta (parity
-- TB-057): the body of the court, virtual or presencial, the day and, when the pauta says it, the hour, and the day the
-- pauta was published where the court counts from it. Never a hearing, never told to the client. Its limit to register
-- for oral argument is counted by the court's rule. Returns the session.
create or replace function api.session_save(p_lawsuit uuid, p_input jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
  v_kind text := p_input ->> 'session_kind';
  v_hour text := nullif(p_input ->> 'hour', '');
  v_day date;
  v_pauta date;
  v_id uuid;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  begin
    v_day := (p_input ->> 'day')::date;
    v_pauta := nullif(p_input ->> 'pauta_on', '')::date;
  exception when others then
    raise exception 'session_when' using errcode = '22023';
  end;
  if v_day is null or v_kind is null or v_kind not in ('virtual', 'presencial')
     or (v_hour is not null and v_hour !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
    raise exception 'session_when' using errcode = '22023';
  end if;
  insert into lawsuits.judgment_sessions (org_id, lawsuit_id, case_id, body, session_kind, session_on, session_hour,
    pauta_on, origin, created_by)
  values (firm, l.id, l.case_id, coalesce(nullif(p_input ->> 'body', ''), 'turma'), v_kind, v_day, v_hour, v_pauta,
          'person', auth.uid())
  returning id into v_id;
  perform private.enqueue('lawsuits.session_limit', v_id::text, firm);
  perform private.record_audit('lawsuits.session_saved', firm, 'session', v_id::text, '{}'::jsonb);
  return v_id;
end
$$;
