-- The firm's WhatsApp as Conexões and the attendance read it, for a person of the firm at aal2: the number in use (or
-- the last one), whether the reader manages the firm account, and how many conversations wait.
create or replace function api.whatsapp_view() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'manages', private.firm_role() in ('owner', 'admin'),
    'number', (select jsonb_build_object('id', n.id, 'provider', n.provider, 'display_phone', n.display_phone,
                                         'verified_name', n.verified_name, 'state', n.state, 'mode', n.mode,
                                         'phone_number_id', case when n.provider = 'simulator' then n.phone_number_id end,
                                         'connected_at', n.connected_at, 'disconnected_at', n.disconnected_at)
               from msg.numbers n where n.org_id = me.org_id
               order by (n.state = 'active') desc, n.connected_at desc limit 1),
    -- The firm's acceptance of the risk of WhatsApp Web (D34, D55): who accepted and when.
    'web_risk', (select jsonb_build_object('accepted_at', w.accepted_at,
                                           'accepted_by', (select p.display_name from core.profiles p where p.id = w.accepted_by))
                 from msg.web_risks w where w.org_id = me.org_id))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
