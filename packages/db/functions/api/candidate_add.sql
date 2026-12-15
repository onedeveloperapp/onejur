-- Who manages the selection adds a candidate to an open vacancy by hand (parity TR-070, TR-071): somebody sent the
-- résumé (indicacao), it came by hand (manual), or the person is in the talent bank (banco: the same person and their
-- agreement, with their résumé, now on this vacancy; the marks of the vacancy they left go). A résumé reserved by the
-- same person comes with them, and OneJur reads it next (work.resume_read). The same e-mail twice on a vacancy is
-- refused. On the record and on the candidate's history. p_fields: {source, name, email, phone, candidate}.
create or replace function api.candidate_add(p_vacancy uuid, p_fields jsonb, p_file uuid) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.hiring_guard();
  v work.vacancies;
  bank work.candidates;
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  v_source text := coalesce(f ->> 'source', 'manual');
  v_name text := btrim(regexp_replace(coalesce(f ->> 'name', ''), '\s+', ' ', 'g'));
  v_email text := nullif(lower(btrim(coalesce(f ->> 'email', ''))), '');
  v_phone text := nullif(regexp_replace(coalesce(f ->> 'phone', ''), '[^0-9]', '', 'g'), '');
  v_file uuid;
  made uuid;
begin
  select * into v from work.vacancies x where x.id = p_vacancy and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v.status <> 'open' then
    raise exception 'vacancy_not_open' using errcode = '22023';
  end if;
  if v_source not in ('indicacao', 'manual', 'banco') then
    raise exception 'source_invalid' using errcode = '22023';
  end if;

  if v_source = 'banco' then
    select * into bank from work.candidates c
    where c.id::text = f ->> 'candidate' and c.org_id = firm and c.bank_agreed_at is not null and c.bank_left_at is null
      and (c.vacancy_id is null or exists (
        select 1 from work.vacancies x where x.id = c.vacancy_id and x.status = 'closed'))
    for update;
    if not found then
      raise exception 'not_in_bank' using errcode = '22023';
    end if;
    delete from work.candidate_marks m where m.candidate_id = bank.id;
    update work.candidates
    set vacancy_id = v.id, source = 'banco', stage = 'inscritos', moved_at = now(), not_followed_at = null,
        reading = case when resume_file_id is null then 'none' else 'waiting' end, reading_code = null, read_at = null,
        updated_at = now()
    where id = bank.id;
    made := bank.id;
    perform private.record_event('candidate', made::text, firm, 'candidate.from_bank', jsonb_build_object('vacancy', v.id));
    if bank.resume_file_id is not null then
      perform private.enqueue('work.resume_read', made::text, firm, '{}'::jsonb, now());
    end if;
  else
    if char_length(v_name) not between 2 and 120 or v_name ~ '[[:cntrl:]]' then
      raise exception 'name_invalid' using errcode = '22023';
    end if;
    if v_email is not null
       and (v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(v_email) > 254) then
      raise exception 'email_invalid' using errcode = '22023';
    end if;
    if v_phone is not null and v_phone !~ '^[0-9]{10,15}$' then
      raise exception 'phone_invalid' using errcode = '22023';
    end if;
    if v_email is not null and exists (select 1 from work.candidates c where c.vacancy_id = v.id and c.email = v_email) then
      raise exception 'already_applied' using errcode = '22023';
    end if;
    if p_file is not null then
      v_file := private.hiring_file_take(firm, p_file, auth.uid());
    end if;
    insert into work.candidates (org_id, vacancy_id, name, email, phone, source, resume_file_id, reading, created_by)
    values (firm, v.id, v_name, v_email, v_phone, v_source, v_file,
            case when v_file is null then 'none' else 'waiting' end, auth.uid())
    returning id into made;
    perform private.record_event('candidate', made::text, firm, 'candidate.added', jsonb_build_object('source', v_source));
    if v_file is not null then
      perform private.enqueue('work.resume_read', made::text, firm, '{}'::jsonb, now());
    end if;
  end if;
  perform private.record_audit('work.candidate_added', firm, 'candidate', made::text,
    jsonb_build_object('source', v_source, 'resume', coalesce(v_file, bank.resume_file_id) is not null));
  perform private.vacancy_attention_sync(v.id);
  return made;
end
$$;
