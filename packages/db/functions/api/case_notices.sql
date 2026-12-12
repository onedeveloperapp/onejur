-- The process notices of a case, for its page (parity AT-058; D55): what went, to whom, when, how it stands at the
-- vendor and its words; and what the case owes still, to whom, when it comes due and what holds it (no WhatsApp, SAIR,
-- no number, the window with no way out of it), or nothing when it only waits for its hour; and who of the case is told,
-- whether they have a WhatsApp and whether the notices to them were stopped, and how.
create or replace function api.case_notices(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'sent', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'person', p.full_name, 'at', s.reserved_at,
                                          'state', coalesce(m.state, s.state), 'error', m.error_code, 'body', m.body)
                       order by s.reserved_at desc)
      from ops.outbound_notices s
      left join core.people p on p.id::text = s.recipient and p.org_id = c.org_id
      left join msg.messages m on m.notice_id = s.id
      where s.subject_type = 'case' and s.subject_id = c.id::text and s.kind like 'notice.%' and s.org_id = c.org_id),
      '[]'::jsonb),
    'due', coalesce((
      select jsonb_agg(jsonb_build_object('kind', x.kind, 'person', p.full_name, 'due_at', x.due_at, 'later', x.due_at > now(),
                                          'blocker', private.notice_blocker(c.org_id, x.wa_id))
                       order by x.due_at)
      from private.notice_candidates(c.id) x
      join core.people p on p.id = x.person_id),
      '[]'::jsonb),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('person_id', r.person_id, 'name', p.full_name, 'phone', r.wa_id is not null,
                                          'stopped', (select t.source from msg.stops t
                                                      where t.org_id = c.org_id and t.wa_id = r.wa_id))
                       order by r.seat, p.full_name)
      from (select distinct on (x.person_id) x.person_id, x.wa_id, x.seat
            from private.notice_recipients(c.id) x order by x.person_id, x.seat) r
      join core.people p on p.id = r.person_id),
      '[]'::jsonb))
  from core.memberships me
  join cases.cases c on c.org_id = me.org_id and c.id = p_case
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
