-- A case's meetings with a lawyer, for its page (parity AT-032): the ask that waits, the next one set, the ones held
-- and not decided, whether the case is stopped until a meeting, and whether the reader decides after one.
create or replace function api.case_meetings(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'decides', private.firm_function() in ('socio', 'advogado') or private.firm_role() in ('owner', 'admin'),
    'paused', (select jsonb_build_object('since', x.started_at) from cases.case_pauses x
               where x.case_id = c.id and x.ended_at is null),
    'meetings', coalesce((select jsonb_agg(private.meeting_json(m.id) || jsonb_build_object('held', m.starts_at <= now())
                                           order by m.created_at desc)
                          from work.client_meetings m
                          where m.case_id = c.id
                            and (m.status in ('offered', 'to_person', 'scheduled')
                                 or (m.status = 'done' and m.decided_at > now() - interval '30 days'))), '[]'::jsonb))
  from core.memberships me
  join cases.cases c on c.org_id = me.org_id and c.id = p_case
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
