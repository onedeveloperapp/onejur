-- Keeps the limit of a session counted by the rule, or why it could not be (a court with no rule, a rule counted from
-- the pauta with no day of it); the line of the limit opens.
create or replace function worker.session_limit_saved(p_session uuid, p_limit jsonb, p_failure text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s lawsuits.judgment_sessions;
begin
  select * into s from lawsuits.judgment_sessions x where x.id = p_session for update;
  if not found or s.status <> 'scheduled' then
    return 'not_due';
  end if;
  if p_failure is not null then
    update lawsuits.judgment_sessions
    set limit_failure = case when p_failure ~ '^[a-z_]{2,40}$' then p_failure else 'limit_failed' end, limit_on = null,
        limit_hour = null, limit_rule = null, updated_at = now()
    where id = s.id;
    perform private.session_lines(s.id);
    return 'failed';
  end if;
  update lawsuits.judgment_sessions
  set limit_on = (p_limit ->> 'on')::date, limit_hour = nullif(p_limit ->> 'hour', ''), limit_rule = p_limit,
      limit_failure = null, updated_at = now()
  where id = s.id;
  perform private.record_work('lawsuits.session_limit', s.org_id, s.case_id, 'session', s.id::text);
  perform private.session_lines(s.id);
  return 'counted';
end
$$;
