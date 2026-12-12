-- The client's links OneJur owes on the WhatsApp (parity AT-047): each adult of a case in formation (and who answers
-- for a minor), with their own party, who never had a link of the case, and whose conversation with the firm's number
-- is inside the 24 hours the client's last message opened, held by OneJur (never a person's), and not stopped. One
-- conversation once per call.
create or replace function private.links_owed(p_case uuid)
returns table (party_id uuid, person_id uuid, first_name text, conversation_id uuid)
language sql stable security definer set search_path = ''
as $$
  select distinct on (v.id) x.id, r.person_id, r.first_name, v.id
  from cases.cases c
  cross join lateral private.notice_recipients(c.id) r
  join cases.parties x on x.id = r.for_party and x.person_id = r.person_id
  join msg.numbers n on n.org_id = c.org_id and n.state = 'active'
  join msg.conversations v on v.number_id = n.id and v.wa_id = r.wa_id
  where c.id = p_case and c.stage in ('intake', 'documents', 'signature')
    and not exists (select 1 from cases.client_link_state l where l.party_id = x.id)
    and v.last_inbound_at > now() - interval '24 hours'
    and v.holder <> 'person'
    and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = v.wa_id)
  order by v.id, x.position
$$;
