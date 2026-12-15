-- What OneJur read of a résumé, applied in the transaction that ends its job (parity TR-069): for each criterion of the
-- vacancy, met, not met or not informed with its excerpt (p_marks: [{criterion, state, excerpt}], each of the
-- vacancy's criteria once), never a score nor an order; a mark a person corrected stays theirs. Or the reading's
-- failure, with its code (p_code): a file that could not be prepared without its picture is never sent, and the card
-- says OneJur did not read it. On the record of OneJur's work and the candidate's history, as the AI's. Answers the
-- reading's state.
create or replace function worker.resume_read_save(p_candidate uuid, p_run uuid, p_marks jsonb, p_code text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c work.candidates;
  n int := 0;
begin
  select * into c from work.candidates x where x.id = p_candidate for update;
  if not found or c.reading <> 'waiting' then
    return coalesce(c.reading, 'gone');
  end if;
  perform set_config('app.actor', 'ai', true);
  if p_code is not null then
    if p_code !~ '^[a-z_]{2,40}$' then
      raise exception 'code_invalid' using errcode = '22023';
    end if;
    update work.candidates set reading = 'failed', reading_code = p_code, updated_at = now() where id = c.id;
    perform private.record_event('candidate', c.id::text, c.org_id, 'candidate.not_read',
      jsonb_build_object('code', p_code));
    return 'failed';
  end if;
  if jsonb_typeof(coalesce(p_marks, 'null'::jsonb)) <> 'array'
     or exists (
       select 1 from jsonb_array_elements(p_marks) x
       where coalesce(x ->> 'state', '') not in ('met', 'unmet', 'unknown')
          or char_length(coalesce(x ->> 'excerpt', '')) > 400
          or not exists (select 1 from work.vacancy_criteria vc
                         where vc.vacancy_id = c.vacancy_id and vc.id::text = x ->> 'criterion')) then
    raise exception 'marks_invalid' using errcode = '22023';
  end if;
  insert into work.candidate_marks (org_id, candidate_id, criterion_id, state, excerpt)
  select c.org_id, c.id, (x ->> 'criterion')::uuid, x ->> 'state',
         case when x ->> 'state' = 'unknown' then null else nullif(btrim(coalesce(x ->> 'excerpt', '')), '') end
  from jsonb_array_elements(p_marks) x
  on conflict (candidate_id, criterion_id) do update
    set state = excluded.state, excerpt = excluded.excerpt
    where candidate_marks.by_one;
  get diagnostics n = row_count;
  update work.candidates set reading = 'read', read_at = now(), reading_code = null, updated_at = now()
  where id = c.id;
  perform private.record_event('candidate', c.id::text, c.org_id, 'candidate.read',
    jsonb_build_object('marks', n, 'run', p_run));
  perform private.record_audit('work.resume_read', c.org_id, 'candidate', c.id::text, jsonb_build_object('marks', n));
  perform private.record_work('work.resume_read', c.org_id, null, 'candidate', c.id::text);
  return 'read';
end
$$;
