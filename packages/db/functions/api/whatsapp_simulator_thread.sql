-- What the simulator's page shows as the client's phone (parity AT-006): the messages between a simulated number and
-- one person, both ways, the last fifty. Only a number of the simulator. Called by the app's server role.
create or replace function api.whatsapp_simulator_thread(p_phone_number_id text, p_wa_id text) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'firm', (select f.name from core.firms f where f.id = n.org_id),
    'display_phone', n.display_phone,
    'active', n.state = 'active',
    'messages', coalesce((select jsonb_agg(x.m order by x.at) from (
        select coalesce(m.wa_at, m.created_at) as at,
               jsonb_build_object('direction', m.direction, 'body', m.body, 'kind', m.kind, 'state', m.state,
                                  'at', coalesce(m.wa_at, m.created_at)) as m
        from msg.messages m join msg.conversations c on c.id = m.conversation_id
        where c.number_id = n.id and c.wa_id = p_wa_id
        order by coalesce(m.wa_at, m.created_at) desc limit 50) x), '[]'::jsonb))
  from msg.numbers n
  where n.provider = 'simulator' and n.phone_number_id = p_phone_number_id
$$;
