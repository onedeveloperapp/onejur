-- A request to delete an account nears its day with nobody answering (core.data_request_due, keyed by the request): the
-- operators hear of it once more. Answers what it did.
create or replace function worker.data_request_due(p_request uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  q core.person_data_requests;
begin
  select * into q from core.person_data_requests x where x.id = p_request for update;
  if q.id is null or q.state <> 'open' or q.reminded_at is not null then
    return 'nothing';
  end if;
  if q.remind_at > now() then
    perform private.enqueue('core.data_request_due', q.id::text, null, '{}'::jsonb, q.remind_at);
    return 'not_due';
  end if;
  update core.person_data_requests x set reminded_at = now() where x.id = q.id;
  perform private.alert_count('deletion_due', 'até ' || to_char(q.due_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'));
  return 'reminded';
end
$$;
