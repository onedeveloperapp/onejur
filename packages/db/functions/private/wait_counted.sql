-- Whether a conversation's waits count in the firm's time to answer (parity AT-052): never on the simulator's numbers
-- nor in a firm marked as testing, nor with the firm's own people (a member's WhatsApp) or its own number.
create or replace function private.wait_counted(p_conversation uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select n.provider <> 'simulator'
         and not exists (select 1 from core.firm_entitlements e where e.org_id = c.org_id and e.test_since is not null)
         and c.wa_id <> coalesce(n.display_phone, '')
         and not exists (select 1 from core.memberships m join core.person_settings s on s.user_id = m.user_id
                         where m.org_id = c.org_id and s.whatsapp = c.wa_id)
  from msg.conversations c join msg.numbers n on n.id = c.number_id
  where c.id = p_conversation
$$;
