-- What finding a lost filing's number in the DJEN reads (parity TB-086): a filing sent with no answer read more than an
-- hour ago and within ten days, not looked at in the last six hours: its court, the day it went, who claims, who is
-- sued, the numbers the firm's lawsuits already have, and the OAB registrations of its lawyers, whose communications
-- the DJEN lists. Null otherwise.
create or replace function worker.lookup_djen_target(p_submission uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', s.org_id, 'court', l.court,
    'sent_on', (coalesce(s.sending_at, s.created_at) at time zone 'America/Sao_Paulo')::date,
    'claimants', coalesce((select jsonb_agg(pe.full_name order by cl.position) from lawsuits.claimants cl
                           join cases.parties pa on pa.id = cl.party_id join core.people pe on pe.id = pa.person_id
                           where cl.lawsuit_id = l.id), '[]'::jsonb),
    'opponent', l.opponent_name,
    'known', coalesce((select jsonb_agg(x.cnj) from lawsuits.lawsuits x where x.org_id = s.org_id and x.cnj is not null),
                      '[]'::jsonb),
    'registrations', coalesce((select jsonb_agg(distinct jsonb_build_object('uf', r.uf, 'number', r.number))
                               from lawsuits.lawyers w join core.bar_registrations r on r.user_id = w.user_id
                               where w.lawsuit_id = l.id), '[]'::jsonb))
  from filing.submissions s
  join lawsuits.lawsuits l on l.id = s.lawsuit_id
  where s.id = p_submission and s.state = 'unknown' and l.status = 'planned'
    and coalesce(s.sending_at, s.created_at) < now() - interval '1 hour'
    and coalesce(s.sending_at, s.created_at) > now() - interval '10 days'
    and (s.djen_looked_at is null or s.djen_looked_at < now() - interval '6 hours')
$$;
