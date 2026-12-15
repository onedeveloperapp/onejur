-- One candidate for who sees their vacancy (parity TR-070): their contact, where they came from, their résumé and
-- OneJur's reading of it, the agreement to the talent bank with the text they read, each criterion with its mark and
-- the excerpt that says it (a person's correction with its reason and name), the comments, and the history from
-- ops.entity_events with who did each thing. Nothing when the person does not see the candidate.
drop function if exists api.candidate_detail(uuid);
create function api.candidate_detail(p_candidate uuid)
returns table (
  id uuid,
  vacancy_id uuid,
  vacancy_title text,
  vacancy_status text,
  name text,
  email text,
  phone text,
  source text,
  stage text,
  created_at timestamptz,
  moved_at timestamptz,
  reading text,
  reading_code text,
  read_at timestamptz,
  resume_file_id uuid,
  resume_name text,
  resume_mime text,
  bank_agreed_at timestamptz,
  bank_text text,
  bank_left_at timestamptz,
  not_followed_at timestamptz,
  marks jsonb,
  comments jsonb,
  events jsonb
)
language sql stable
as $$
  select c.id, c.vacancy_id, v.title, v.status, c.name, c.email, c.phone, c.source, c.stage, c.created_at, c.moved_at,
    c.reading, c.reading_code, c.read_at, c.resume_file_id, f.name, f.mime, c.bank_agreed_at, c.bank_text,
    c.bank_left_at, c.not_followed_at,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'position', vc.position, 'criterion', vc.text, 'state', m.state, 'excerpt', m.excerpt,
        'by_one', m.by_one, 'reason', m.corrected_reason, 'at', m.corrected_at, 'by', p.display_name)
        order by vc.position)
      from work.candidate_marks m
      join work.vacancy_criteria vc on vc.id = m.criterion_id
      left join core.profiles p on p.id = m.corrected_by
      where m.candidate_id = c.id), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'body', k.body, 'at', k.created_at, 'author', p.display_name,
                                          'mine', k.author_id = (select auth.uid()))
                       order by k.created_at, k.id)
      from work.candidate_comments k
      left join core.profiles p on p.id = k.author_id
      where k.candidate_id = c.id), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object('kind', e.kind, 'detail', e.detail, 'at', e.at, 'actor', e.actor_type,
                                          'by', p.display_name)
                       order by e.at, e.id)
      from ops.entity_events e
      left join core.profiles p on p.id = e.actor_id and e.actor_type in ('person', 'support')
      where e.entity_type = 'candidate' and e.entity_id = c.id::text and e.org_id = c.org_id), '[]'::jsonb)
  from work.candidates c
  left join work.vacancies v on v.id = c.vacancy_id
  left join docs.files f on f.id = c.resume_file_id
  where c.id = p_candidate
$$;
