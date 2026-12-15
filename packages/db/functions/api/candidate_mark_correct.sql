-- A person who sees the vacancy corrects what OneJur marked of a criterion, with the reason (parity TR-070): met, not
-- met or not informed; the excerpt OneJur read stays beside it, and the mark says it was a person's. On the record and
-- on the candidate's history with the person's name.
create or replace function api.candidate_mark_correct(p_mark uuid, p_state text, p_reason text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  m work.candidate_marks;
  c work.candidates;
  firm uuid;
  why text := btrim(regexp_replace(coalesce(p_reason, ''), '\s+', ' ', 'g'));
begin
  select * into m from work.candidate_marks x where x.id = p_mark and x.org_id = private.firm() for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select * into c from work.candidates x where x.id = m.candidate_id;
  if c.vacancy_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  firm := private.hiring_guard(c.vacancy_id);
  if coalesce(p_state, '') not in ('met', 'unmet', 'unknown') then
    raise exception 'state_invalid' using errcode = '22023';
  end if;
  if char_length(why) not between 3 and 300 or why ~ '[[:cntrl:]]' then
    raise exception 'reason_invalid' using errcode = '22023';
  end if;
  update work.candidate_marks
  set state = p_state, by_one = false, corrected_by = auth.uid(), corrected_reason = why, corrected_at = now()
  where id = m.id;
  perform private.record_event('candidate', c.id::text, firm, 'candidate.mark_corrected',
    jsonb_build_object('criterion', m.criterion_id, 'from', m.state, 'to', p_state));
  perform private.record_audit('work.candidate_mark_corrected', firm, 'candidate', c.id::text,
    jsonb_build_object('from', m.state, 'to', p_state));
end
$$;
