-- What waits of a vacancy's candidates, set again by the command that changed them (a move, a new candidate, "não
-- seguiu", a vacancy closed or its interviewers changed), in its transaction: the rows of work.candidatos_parados of
-- that vacancy become what private.candidates_waiting says now, `since` kept for a row that stays. Time alone (a
-- candidate passing the days) is the hourly check's.
create or replace function private.vacancy_attention_sync(p_vacancy uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d ops.attention_due;
  v_org uuid;
begin
  select v.org_id into v_org from work.vacancies v where v.id = p_vacancy;
  if v_org is null then
    return;
  end if;
  delete from ops.attention a
  where a.org_id = v_org and a.kind = 'work.candidatos_parados' and a.subject_type = 'vacancy'
    and a.subject_id like p_vacancy::text || ':%'
    and not exists (
      select 1 from private.candidates_waiting(p_vacancy) w where w.subject_id = a.subject_id
    );
  for d in select * from private.candidates_waiting(p_vacancy) loop
    perform private.attention_open('work.candidatos_parados', d.org_id, d.subject_type, d.subject_id, null, d.for_user,
      null, null, null, d.detail);
  end loop;
end
$$;
