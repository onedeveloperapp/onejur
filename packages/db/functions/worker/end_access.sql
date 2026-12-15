-- The day of a person's exit came (work.end_access, keyed by the person of the Time; parity TR-063): OneJur ends the
-- account's access to the firm by itself (private.team_access_end). An exit moved later, or still to come, waits for
-- its day again; one already ended, undone or of the titular does nothing. Answers what it did.
create or replace function worker.end_access(p_person uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v work.team_people;
begin
  select * into v from work.team_people t where t.id = p_person for update;
  if v.id is null or v.user_id is null or v.left_kind is distinct from 'registered' or v.access_ended_at is not null then
    return 'nothing';
  end if;
  if private.brasilia_start(v.left_on) > now() then
    perform private.enqueue('work.end_access', v.id::text, v.org_id, '{}'::jsonb, private.brasilia_start(v.left_on));
    return 'not_due';
  end if;
  return case when private.team_access_end(v.id) then 'ended' else 'nothing' end;
end
$$;
