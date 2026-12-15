-- Who manages the selection closes a vacancy (parity TR-071; LGPD): its public link stops at once; who agreed to the
-- talent bank, and who was hired, stays; everybody else leaves with their résumé, their marks, comments and history
-- (private.candidate_forget; the bytes by the queue). What waited of its candidates closes. A draft may be closed too,
-- and a closed vacancy does not change. Answers {removed, kept}. On the record with the counts.
create or replace function api.vacancy_close(p_vacancy uuid) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.hiring_guard();
  v work.vacancies;
  c uuid;
  removed int := 0;
  kept int;
begin
  select * into v from work.vacancies x where x.id = p_vacancy and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v.status = 'closed' then
    raise exception 'vacancy_closed' using errcode = '22023';
  end if;
  update core.access_links set revoked_at = now() where id = v.link_id and revoked_at is null;
  for c in
    select x.id from work.candidates x
    where x.vacancy_id = v.id and x.stage <> 'contratado' and (x.bank_agreed_at is null or x.bank_left_at is not null)
  loop
    perform private.candidate_forget(c);
    removed := removed + 1;
  end loop;
  select count(*) into kept from work.candidates x where x.vacancy_id = v.id;
  update work.vacancies set status = 'closed', closed_at = now(), closed_by = auth.uid(), updated_at = now()
  where id = v.id;
  delete from ops.attention a
  where a.org_id = firm and a.kind = 'work.candidatos_parados' and a.subject_type = 'vacancy'
    and a.subject_id like v.id::text || ':%';
  perform private.record_audit('work.vacancy_closed', firm, 'vacancy', v.id::text,
    jsonb_build_object('removed', removed, 'kept', kept));
  return jsonb_build_object('removed', removed, 'kept', kept);
end
$$;
