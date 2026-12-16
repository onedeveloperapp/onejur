-- What reading a lawsuit's course reads (parity TB-061): its number and court, whether its firm is a test firm (whose
-- lawsuits are read at the test court) and whether it runs on the simulators (the user, 2026-12-16), when its reading
-- is due. Null for a lawsuit with no number, or not due.
create or replace function worker.course_target(p_lawsuit uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('org_id', l.org_id, 'cnj', l.cnj, 'court', l.court,
    'test_firm', exists (select 1 from core.firm_entitlements e where e.org_id = l.org_id and e.test_since is not null),
    'stand_ins', private.firm_stand_ins(l.org_id),
    'aggregator', coalesce((select private.knobs()) ->> 'court_aggregator', 'none'))
  from lawsuits.lawsuits l
  left join lawsuits.course_reads r on r.lawsuit_id = l.id
  where l.id = p_lawsuit and l.cnj is not null and l.status = 'filed'
    and coalesce((select private.knobs()) ->> 'court_tracking', 'on') = 'on'
    and (r.lawsuit_id is null or r.next_at <= now())
$$;
