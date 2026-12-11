-- What the rule of the case reads of a case (docs/PLANO.md 4.2; packages/rules caso.ts, CaseFacts): ids, counts and
-- instants, never a person's words, with the revision they were read at. Null for a case that is gone.
create or replace function worker.case_facts(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'rev', private.case_rev(c.id),
    'facts', jsonb_build_object(
      'stage', c.stage,
      'stage_since', c.stage_since,
      'opened_at', c.opened_at,
      'is_test', c.is_test,
      'authors', (select count(*) from cases.parties x where x.case_id = c.id and x.role = 'author'),
      'minors', (select count(*) from cases.parties x join core.people p on p.id = x.person_id
                 where x.case_id = c.id and x.role = 'author' and p.birth_date > (current_date - interval '18 years')),
      'link', jsonb_build_object('state', 'none', 'sent_at', null, 'opened_at', null),
      'closed', case when c.stage in ('closed', 'refused')
                     then jsonb_build_object('by_one', c.closed_by_one, 'acknowledged', c.close_acked_at is not null)
                end
    )
  )
  from cases.cases c where c.id = p_case
$$;
