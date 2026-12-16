-- The firm's WhatsApp as Conexões and the attendance read it, for a person of the firm at aal2: the number in use (or
-- the last one), whether the reader manages the firm account, and how many conversations wait. A number of WhatsApp
-- Web says whether it answers (ready, or offline since when); the linking by QR open, or ended in the last ten minutes,
-- says how it stands, and its QR goes only to who manages the firm account, who reads it with the firm's phone.
-- `stand_ins` says whether the operator turned the firm's simulators on (the user, 2026-12-16), with which the
-- simulator may be connected as the firm's number.
create or replace function api.whatsapp_view() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'manages', private.firm_role() in ('owner', 'admin'),
    'stand_ins', private.firm_stand_ins(me.org_id),
    'number', (select jsonb_build_object('id', n.id, 'provider', n.provider, 'display_phone', n.display_phone,
                                         'verified_name', n.verified_name, 'state', n.state, 'mode', n.mode,
                                         'phone_number_id', case when n.provider = 'simulator' then n.phone_number_id end,
                                         'connected_at', n.connected_at, 'disconnected_at', n.disconnected_at,
                                         'disconnect_reason', n.disconnect_reason, 'web_state', n.web_state,
                                         'web_offline_since', n.web_offline_since)
               from msg.numbers n where n.org_id = me.org_id
               order by (n.state = 'active') desc, n.connected_at desc limit 1),
    'link', (select jsonb_build_object('id', l.id, 'state', l.state, 'again', l.number_id is not null and l.state <> 'linked',
                                       'qr', case when private.firm_role() in ('owner', 'admin') then l.qr end,
                                       'qr_at', l.qr_at, 'failure', l.failure, 'created_at', l.created_at,
                                       'ended_at', l.ended_at)
             from msg.web_links l
             where l.org_id = me.org_id and (l.ended_at is null or l.ended_at > now() - interval '10 minutes')
             order by l.created_at desc limit 1),
    -- The firm's acceptance of the risk of WhatsApp Web (D34, D55): who accepted and when.
    'web_risk', (select jsonb_build_object('accepted_at', w.accepted_at,
                                           'accepted_by', (select p.display_name from core.profiles p where p.id = w.accepted_by))
                 from msg.web_risks w where w.org_id = me.org_id))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
