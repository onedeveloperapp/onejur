-- A person who sees the vacancy says a candidate "não seguiu" (parity TR-070): they leave the board's work, kept on the
-- vacancy until it closes, and come back by being moved to a column. Never on a vacancy that is not open. On the
-- record and on the candidate's history with the person's name.
create or replace function api.candidate_not_followed(p_candidate uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c work.candidates;
  firm uuid;
begin
  select * into c from work.candidates x where x.id = p_candidate and x.org_id = private.firm() for update;
  if not found or c.vacancy_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  firm := private.hiring_guard(c.vacancy_id);
  if not exists (select 1 from work.vacancies v where v.id = c.vacancy_id and v.status = 'open') then
    raise exception 'vacancy_not_open' using errcode = '22023';
  end if;
  if c.not_followed_at is not null then
    return;
  end if;
  update work.candidates set not_followed_at = now(), moved_at = now(), updated_at = now() where id = c.id;
  perform private.record_event('candidate', c.id::text, firm, 'candidate.not_followed',
    jsonb_build_object('stage', c.stage));
  perform private.record_audit('work.candidate_not_followed', firm, 'candidate', c.id::text,
    jsonb_build_object('stage', c.stage));
  perform private.vacancy_attention_sync(c.vacancy_id);
end
$$;
