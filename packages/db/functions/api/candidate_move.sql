-- A person who sees the vacancy moves a candidate to another column of the board (parity TR-070): only a person moves
-- a candidate, never OneJur, and the move is on the candidate's history with that person's name. A candidate who "não
-- seguiu" comes back by being moved. Never on a vacancy that is not open. Answers the column. On the record.
create or replace function api.candidate_move(p_candidate uuid, p_stage text) returns text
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
  if coalesce(p_stage, '') not in ('inscritos', 'triagem', 'entrevista_rh', 'teste', 'entrevista_gestor', 'proposta',
                                   'contratado') then
    raise exception 'stage_invalid' using errcode = '22023';
  end if;
  if c.stage = p_stage and c.not_followed_at is null then
    return c.stage;
  end if;
  update work.candidates
  set stage = p_stage, not_followed_at = null, moved_at = now(), updated_at = now()
  where id = c.id;
  perform private.record_event('candidate', c.id::text, firm, 'candidate.moved',
    jsonb_build_object('from', c.stage, 'to', p_stage, 'back', c.not_followed_at is not null));
  perform private.record_audit('work.candidate_moved', firm, 'candidate', c.id::text,
    jsonb_build_object('from', c.stage, 'to', p_stage));
  perform private.vacancy_attention_sync(c.vacancy_id);
  return p_stage;
end
$$;
