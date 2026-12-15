-- The firm's vacancies for who reads (parity TR-067): every one to who manages the selection, the ones they interview
-- for to an interviewer (the policies of work.*), the open ones first, then the drafts, then the closed; each with its
-- public link while open, its criteria in order with what the rule said of each, its interviewers by name, and the
-- counts of its board, counted here: the candidates in course (on the board, not "não seguiu", not hired), those nobody
-- moved for hiring.stale_days days, the hired, and those "não seguiu". Empty without a firm or below aal2.
drop function if exists api.vacancies();
create function api.vacancies()
returns table (
  id uuid,
  title text,
  bond text,
  cost_center_id uuid,
  about text,
  status text,
  token text,
  rule_version text,
  opened_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz,
  criteria jsonb,
  interviewers jsonb,
  in_course int,
  waiting int,
  hired int,
  not_followed int
)
language sql stable
as $$
  with knobs as (
    select greatest(coalesce(((select private.knobs()) -> 'hiring' ->> 'stale_days')::int, 3), 1) as days
  )
  select v.id, v.title, v.bond, v.cost_center_id, v.about, v.status, private.vacancy_token(v.id), v.rule_version,
    v.opened_at, v.closed_at, v.created_at,
    coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'position', c.position, 'text', c.text,
                                                  'factor', c.factor, 'rule', c.rule_version) order by c.position)
              from work.vacancy_criteria c where c.vacancy_id = v.id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id', i.user_id, 'name', p.display_name)
                               order by lower(coalesce(p.display_name, '')), i.user_id)
              from work.vacancy_interviewers i left join core.profiles p on p.id = i.user_id
              where i.vacancy_id = v.id), '[]'::jsonb),
    (select count(*)::int from work.candidates c
     where c.vacancy_id = v.id and c.not_followed_at is null and c.stage <> 'contratado'),
    (select count(*)::int from work.candidates c, knobs k
     where c.vacancy_id = v.id and v.status = 'open' and c.not_followed_at is null and c.stage <> 'contratado'
       and c.moved_at < now() - make_interval(days => k.days)),
    (select count(*)::int from work.candidates c where c.vacancy_id = v.id and c.stage = 'contratado'),
    (select count(*)::int from work.candidates c where c.vacancy_id = v.id and c.not_followed_at is not null)
  from work.vacancies v
  where v.org_id = (select private.firm())
  order by case v.status when 'open' then 0 when 'draft' then 1 else 2 end,
    coalesce(v.closed_at, v.opened_at, v.created_at) desc, v.id
$$;
