-- work.resume_from_conversation is due for every candidate who came by WhatsApp, on an open vacancy, with no résumé, whose
-- conversation brought a kept PDF or Word document within a résumé's limits from a day before the candidacy on, with no
-- job for it (E: the hourly net under the attendance's own call); the latest such file.
create or replace function worker.reconcile_resume_from_conversation() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('work.resume_from_conversation', x.id::text, x.org_id, jsonb_build_object('file', x.file),
                               now()))::int
  from (
    select c.id, c.org_id,
      (select f.id from msg.messages m
       join docs.files f on f.id = m.media_file_id and f.state = 'stored'
       join ref.file_purposes r on r.purpose = 'hiring'
       where m.conversation_id = c.conversation_id and m.direction = 'in' and m.created_at >= c.created_at - interval '1 day'
         and f.mime = any (r.mimes) and f.bytes <= r.max_bytes
       order by m.created_at desc limit 1) as file
    from work.candidates c
    join work.vacancies v on v.id = c.vacancy_id and v.status = 'open'
    where c.resume_file_id is null and c.conversation_id is not null
      and not exists (select 1 from ops.jobs j where j.kind = 'work.resume_from_conversation' and j.key = c.id::text)
  ) x
  where x.file is not null
$$;
