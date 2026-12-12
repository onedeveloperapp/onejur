-- What the attendant reads on the test phone (msg.attendant_test; parity AT-038): the firm as the turn reads it
-- (private.turn_firm), the test conversation's messages, the triage under way, and, as the client of the case chosen,
-- the case's client by their first name with that case alone. No meeting is read: the phone simulates the conversation
-- alone. Null when the test does not wait for an answer.
create or replace function worker.attendant_test_target(p_test uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'profile_name', null,
    'wa_id', '',
    'person', (select jsonb_build_object('id', p.id, 'first_name', split_part(btrim(p.full_name), ' ', 1))
               from cases.parties x join core.people p on p.id = x.person_id
               where x.case_id = t.case_id and x.role = 'author' order by x.position, x.added_at limit 1),
    'cases', coalesce((select jsonb_build_array(jsonb_build_object(
                          'numero', k.number, 'area', a.name, 'etapa', k.stage,
                          'link_enviado', exists (select 1 from cases.client_link_state l
                                                  where l.case_id = k.id and l.sent_at is not null and l.ended_at is null)))
                       from cases.cases k left join core.firm_areas a on a.id = k.area_id
                       where k.id = t.case_id), '[]'::jsonb),
    'meeting', jsonb_build_object('open', null, 'next', null, 'offer', null, 'case_id', null),
    'intake', t.intake,
    'messages', t.messages,
    'newest', t.asked_at)
    || private.turn_firm(t.org_id)
  from msg.attendant_tests t
  where t.id = p_test and t.status = 'waiting'
$$;
