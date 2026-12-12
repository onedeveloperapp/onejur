-- What OneJur says about documents in a conversation (msg.paper_ask; parity AT-040): the client's first name, the
-- document that just arrived (to say back), and the next one owed, one at a time, with whether the client may not have
-- it; null when nothing may be written.
create or replace function worker.paper_ask_target(p_conversation uuid, p_received uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'first_name', (select split_part(btrim(p.full_name), ' ', 1) from core.people p where p.id = c.person_id),
    'received', (select jsonb_build_object('name', n.name, 'kind', n.kind) from cases.needs n where n.id = p_received),
    'asked', w.paper_asked,
    'next', (select jsonb_build_object('need_id', o.need_id, 'name', o.name, 'kind', o.kind, 'refused', o.refused_reason,
                                       'whose', o.whose, 'essential', o.essential)
             from private.papers_owed(c.id) o limit 1),
    'can_write', c.holder <> 'person' and c.last_inbound_at > now() - interval '24 hours'
                 and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id))
  from msg.conversations c
  left join msg.conversation_flow w on w.conversation_id = c.id
  where c.id = p_conversation
$$;
