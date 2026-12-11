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
      -- The newest link of the case: open while it lives and its days last, ended once ended or past them.
      'link', coalesce((select jsonb_build_object(
                          'state', case when l.ended_at is null and l.expires_at > now() then 'open' else 'ended' end,
                          'made_at', l.made_at, 'sent_at', l.sent_at, 'opened_at', l.opened_at,
                          'expires_at', l.expires_at)
                        from cases.client_link_state l where l.case_id = c.id
                        order by (l.ended_at is null) desc, l.made_at desc limit 1),
                       jsonb_build_object('state', 'none')),
      'closed', case when c.stage in ('closed', 'refused')
                     then jsonb_build_object('by_one', c.closed_by_one, 'acknowledged', c.close_acked_at is not null)
                end
    )
  )
  from cases.cases c where c.id = p_case
$$;
