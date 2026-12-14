-- The sessions of judgment whose limit to register for oral argument waits for the lawyer's word (parity TB-057).
create or replace function private.attention_session_limit() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'session', s.id::text, s.case_id, null::uuid,
         (s.limit_on::text || ' ' || coalesce(s.limit_hour, '23:59'))::timestamp
           at time zone coalesce(c.zone, 'America/Sao_Paulo'),
         null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.judgment_sessions s
  join lawsuits.lawsuits l on l.id = s.lawsuit_id
  left join ref.courts c on c.acronym = l.court
  where s.status = 'scheduled' and s.oral = 'pending' and s.limit_on is not null
$$;
