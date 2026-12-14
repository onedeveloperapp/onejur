-- The person's latest night's summary (parity TR-002): its state, the paragraphs and the numbers they were written
-- around, or why not. Null when never asked.
create or replace function api.night_summary_mine() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', s.id, 'from_at', s.from_at, 'asked_at', s.asked_at,
                            'state', case when s.state = 'asked' and s.asked_at < now() - interval '10 minutes'
                                          then 'failed' else s.state end,
                            'paragraphs', s.paragraphs, 'failure', coalesce(s.failure,
                              case when s.state = 'asked' and s.asked_at < now() - interval '10 minutes'
                                   then 'not_written' end),
                            'written_at', s.written_at)
  from work.night_summaries s
  where s.user_id = auth.uid() and s.org_id = private.firm()
  order by s.asked_at desc
  limit 1
$$;
