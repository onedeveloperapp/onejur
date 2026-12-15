-- Who sees the vacancy writes on a candidate after the talk (parity TR-070). Answers the comment. On the record (its
-- length, never its words).
create or replace function api.candidate_comment(p_candidate uuid, p_body text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c work.candidates;
  firm uuid;
  v_body text := btrim(coalesce(p_body, ''));
  made uuid;
begin
  select * into c from work.candidates x where x.id = p_candidate and x.org_id = private.firm();
  if not found or c.vacancy_id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  firm := private.hiring_guard(c.vacancy_id);
  if char_length(v_body) not between 1 and 4000 then
    raise exception 'body_invalid' using errcode = '22023';
  end if;
  insert into work.candidate_comments (org_id, candidate_id, author_id, body)
  values (firm, c.id, auth.uid(), v_body)
  returning id into made;
  perform private.record_audit('work.candidate_commented', firm, 'candidate', c.id::text,
    jsonb_build_object('length', char_length(v_body)));
  return made;
end
$$;
