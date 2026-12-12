-- Where the check of a client's data stands in a conversation (msg.data_check; parity AT-042): the person's record as
-- the papers use it, the step and the client's last words after it, whether it may begin (the identity accepted, every
-- essential document sent, nothing asked, never checked), whether the authorization of the firm's broadcasts is asked
-- at its end, and whether the conversation may be written to.
create or replace function worker.data_check_target(p_conversation uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', c.org_id,
    'person', jsonb_build_object('id', p.id, 'full_name', p.full_name, 'cpf', p.cpf, 'birth_date', p.birth_date,
                                 'nationality', p.nationality, 'marital_status', p.marital_status,
                                 'profession', p.profession, 'street', p.street, 'address_number', p.address_number,
                                 'complement', p.complement, 'district', p.district, 'city', p.city, 'uf', p.uf,
                                 'postal_code', p.postal_code, 'checked', p.data_checked_at is not null,
                                 'minor', p.birth_date is not null and p.birth_date > (current_date - interval '18 years')::date),
    'step', w.chat_step,
    'said', (select m.body from msg.messages m where m.conversation_id = c.id and m.direction = 'in' and m.body is not null
             -- When OneJur received it, never the vendor's time, which comes in whole seconds.
             and m.created_at > coalesce((w.chat_step ->> 'at')::timestamptz, '-infinity'::timestamptz)
             order by m.created_at desc, m.id desc limit 1),
    'may_begin', p.data_checked_at is null and w.chat_step is null and w.paper_asked is null
                 and not exists (select 1 from private.papers_owed(c.id))
                 and exists (select 1 from cases.needs n join cases.parties x on x.case_id = n.case_id
                             join cases.cases k on k.id = n.case_id
                             where x.person_id = p.id and n.kind = 'identity' and n.state = 'accepted'
                               and (n.party_id is null or n.party_id = x.id)
                               and k.stage in ('intake', 'documents', 'signature')),
    -- Whether the attendant asks for the authorization of the firm's broadcasts at the end (D35; AT-067): only when the
    -- platform asks it, and only of who never answered.
    'ask_broadcast', coalesce(((select private.knobs()) #>> '{broadcasts,ask}')::boolean, false)
                     and not exists (select 1 from msg.authorizations a where a.org_id = c.org_id and a.wa_id = c.wa_id
                                       and a.revoked_at is null),
    'can_write', c.holder <> 'person' and c.last_inbound_at > now() - interval '24 hours'
                 and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id))
  from msg.conversations c
  join core.people p on p.id = c.person_id
  left join msg.conversation_flow w on w.conversation_id = c.id
  where c.id = p_conversation
$$;
