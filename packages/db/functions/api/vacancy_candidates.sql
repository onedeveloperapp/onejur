-- The candidates of a vacancy on its board (parity TR-070), for who sees it: in the order they arrived within each
-- column, never by what OneJur read; each with where they came from, OneJur's reading and each criterion's mark by its
-- number (met, not met, not informed; never a count of them nor a score), whether they agreed to the talent bank, how
-- many comments, when a person last moved them, and "não seguiu".
drop function if exists api.vacancy_candidates(uuid);
create function api.vacancy_candidates(p_vacancy uuid)
returns table (
  id uuid,
  name text,
  source text,
  stage text,
  created_at timestamptz,
  moved_at timestamptz,
  reading text,
  reading_code text,
  not_followed boolean,
  bank boolean,
  comments int,
  marks jsonb
)
language sql stable
as $$
  select c.id, c.name, c.source, c.stage, c.created_at, c.moved_at, c.reading, c.reading_code,
    c.not_followed_at is not null, c.bank_agreed_at is not null and c.bank_left_at is null,
    (select count(*)::int from work.candidate_comments k where k.candidate_id = c.id),
    coalesce((select jsonb_agg(jsonb_build_object('position', vc.position, 'state', m.state, 'by_one', m.by_one)
                               order by vc.position)
              from work.candidate_marks m join work.vacancy_criteria vc on vc.id = m.criterion_id
              where m.candidate_id = c.id), '[]'::jsonb)
  from work.candidates c
  where c.vacancy_id = p_vacancy
  order by c.created_at, c.id
$$;
