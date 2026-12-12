-- The signing links OneJur owes on the WhatsApp (parity AT-041): each open envelope of a paper of the case, to each of
-- its signers with an address to sign, never told before, whose conversation with the firm's number is inside the 24
-- hours, held by OneJur (never a person's) and not stopped. The paper's kind and the address go with it.
create or replace function private.signature_links_owed(p_case uuid)
returns table (envelope_id uuid, party_id uuid, kind text, url text, first_name text, conversation_id uuid)
language sql stable security definer set search_path = ''
as $$
  select e.id, (sg ->> 'party_id')::uuid, cp.kind, sg ->> 'sign_url', split_part(btrim(p.full_name), ' ', 1), v.id
  from docs.signature_envelopes e
  join docs.case_papers cp on cp.id = e.paper_id and cp.document_id = e.document_id and cp.state = 'issued'
  cross join lateral jsonb_array_elements(e.signers) sg
  join cases.parties x on x.id = (sg ->> 'party_id')::uuid
  join core.people p on p.id = x.person_id
  join msg.numbers n on n.org_id = e.org_id and n.state = 'active'
  join msg.conversations v on v.number_id = n.id and v.wa_id = private.wa_of(p.phone)
  where e.case_id = p_case and e.state = 'open'
    and coalesce(sg ->> 'sign_url', '') ~ '^https?://'
    and not exists (select 1 from msg.signature_tells t where t.envelope_id = e.id and t.party_id = x.id)
    and v.last_inbound_at > now() - interval '24 hours'
    and v.holder <> 'person'
    and not exists (select 1 from msg.stops s where s.org_id = e.org_id and s.wa_id = v.wa_id)
$$;
