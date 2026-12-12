-- What OneJur writes to a client about a meeting (msg.meeting_word and msg.meeting_reminder; parity AT-032): the meeting,
-- the client's first name, the firm's name, whether the conversation's 24 hours are open, and why (the reminder, the
-- lawyer's outcome after the meeting). Null when there is nothing to write: a reminder of a meeting no longer set, or
-- already sent; an ask no longer waiting; an outcome other than seguir.
create or replace function worker.meeting_word_target(p_meeting uuid, p_what text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select private.meeting_json(m.id) || jsonb_build_object(
    'org_id', m.org_id,
    'what', p_what,
    'firm', (select f.name from core.firms f where f.id = m.org_id),
    'first_name', (select split_part(btrim(p.full_name), ' ', 1) from core.people p where p.id = c.person_id),
    'window_open', c.last_inbound_at > now() - interval '24 hours',
    'is_case_lawyer', exists (select 1 from cases.cases k where k.id = m.case_id and k.responsible_id = m.lawyer_id),
    'previous', (select x.outcome from work.client_meetings x where x.conversation_id = m.conversation_id
                 and x.status = 'done' and x.id <> m.id order by x.decided_at desc limit 1))
  from work.client_meetings m
  join msg.conversations c on c.id = m.conversation_id
  where m.id = p_meeting
    and case p_what
          when 'reminder' then m.status = 'scheduled' and m.reminded_at is null and m.starts_at > now()
                               and m.starts_at - interval '24 hours' > m.booked_at
          when 'offer' then m.status in ('offered', 'to_person')
          when 'go_on' then m.status = 'done' and m.outcome = 'seguir'
          else false
        end
$$;
