-- The line of a session's limit to register for oral argument (parity TB-057): open, due at the limit, while the
-- session is scheduled, its limit counted and nobody said whether the lawyer registers.
create or replace function private.session_lines(p_session uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s lawsuits.judgment_sessions;
  v_zone text;
begin
  select * into s from lawsuits.judgment_sessions x where x.id = p_session;
  if not found then
    return;
  end if;
  if s.status = 'scheduled' and s.oral = 'pending' and s.limit_on is not null then
    select c.zone into v_zone from lawsuits.lawsuits l join ref.courts c on c.acronym = l.court where l.id = s.lawsuit_id;
    perform private.attention_open('lawsuits.session_limit', s.org_id, 'session', s.id::text, s.case_id, null,
      (s.limit_on::text || ' ' || coalesce(s.limit_hour, '23:59'))::timestamp at time zone coalesce(v_zone, 'America/Sao_Paulo'));
  else
    perform private.attention_close('lawsuits.session_limit', s.org_id, 'session', s.id::text);
  end if;
  perform private.enqueue('cases.state', s.case_id::text, s.org_id);
end
$$;
