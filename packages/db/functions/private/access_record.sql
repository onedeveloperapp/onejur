-- The trail of entries (parity OP-022, ID-014): a session the sign-in service opens is a row 'signin', and the moment
-- it passes the second factor (aal1 to aal2, the same session) a row 'factor', each with the address and the agent the
-- service kept. Recording never stops a sign-in (the rule of OP-022): a failure here only counts an alert of the
-- database, with no personal data. A definer: the trigger runs as the sign-in service. The row is read whole as json,
-- so a column the service drops some day leaves the field empty instead of failing.
create or replace function private.access_record() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
declare
  row_json jsonb := to_jsonb(new);
  v_aal text := coalesce(nullif(row_json ->> 'aal', ''), 'aal1');
  v_event text;
begin
  if tg_op = 'INSERT' then
    v_event := 'signin';
  elsif v_aal <> 'aal1' and (to_jsonb(old) ->> 'aal') is distinct from v_aal then
    v_event := 'factor';
  else
    return new;
  end if;
  begin
    insert into ops.access_events (user_id, session_id, event, aal, ip, user_agent)
    values (
      (row_json ->> 'user_id')::uuid,
      (row_json ->> 'id')::uuid,
      v_event,
      v_aal,
      nullif(row_json ->> 'ip', '')::inet,
      left(nullif(btrim(row_json ->> 'user_agent'), ''), 512)
    );
  exception when others then
    begin
      perform private.alert_count('database', 'access_trail', sqlstate);
    exception when others then
      null;
    end;
  end;
  return new;
end
$$;
