-- The client's links of a case OneJur would write on the WhatsApp (msg.client_link; parity AT-047): how much the firm
-- lets it do alone (the decision send_client_link), the firm's own words before the link (AT-026) and each link owed.
create or replace function worker.client_link_target(p_case uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'mode', (select m.mode from private.autonomy_mode(c.org_id, 'send_client_link') m),
    'link_steps', (select f.body from msg.firm_messages f where f.org_id = c.org_id and f.key = 'link_steps'
                   order by f.version desc limit 1),
    'items', coalesce((select jsonb_agg(jsonb_build_object('party_id', o.party_id, 'first_name', o.first_name))
                       from private.links_owed(c.id) o), '[]'::jsonb))
  from cases.cases c where c.id = p_case
$$;
