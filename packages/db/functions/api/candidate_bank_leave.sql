-- A person leaves the talent bank, by asking the firm (parity TR-071; LGPD): who manages the selection records it. On a
-- vacancy still open, the candidacy goes on and the person leaves when it closes; otherwise they leave now, with their
-- résumé (private.candidate_forget). On the record.
create or replace function api.candidate_bank_leave(p_candidate uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.hiring_guard();
  c work.candidates;
begin
  select * into c from work.candidates x where x.id = p_candidate and x.org_id = firm for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if c.bank_agreed_at is null or c.bank_left_at is not null then
    raise exception 'not_in_bank' using errcode = '22023';
  end if;
  perform private.record_audit('work.candidate_bank_left', firm, 'candidate', c.id::text, '{}'::jsonb);
  if c.vacancy_id is not null and exists (
    select 1 from work.vacancies v where v.id = c.vacancy_id and v.status = 'open') then
    update work.candidates set bank_left_at = now(), updated_at = now() where id = c.id;
    perform private.record_event('candidate', c.id::text, firm, 'candidate.bank_left', '{}'::jsonb);
    return 'left';
  end if;
  perform private.candidate_forget(c.id);
  return 'forgotten';
end
$$;
