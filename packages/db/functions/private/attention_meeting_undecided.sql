-- The predicate of work.meeting_undecided (parity AT-032, AT-053): a meeting held that nobody said how the case goes on
-- after, shown to its lawyer from the end of the day after it (Brasília) on.
create or replace function private.attention_meeting_undecided() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select m.org_id, 'meeting', m.id::text, m.case_id, m.lawyer_id,
         ((date_trunc('day', m.ends_at at time zone 'America/Sao_Paulo') + interval '2 days')
           at time zone 'America/Sao_Paulo'),
         null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from work.client_meetings m
  where m.status = 'scheduled' and m.ends_at < now()
$$;
