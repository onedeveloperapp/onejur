-- The documents OneJur asks in a conversation, one at a time (parity AT-040, CA-037): of the person's newest case in
-- formation (documents stage, not stopped until a meeting), the needs still owed or refused that are theirs to send
-- (their own, the case's, or of a minor they answer for), the essential first, then the ones the client may not have,
-- each group with the refused first, then in the case's order; each with whose it is. Empty when the conversation may
-- not be written to (outside the 24 hours, held by a person, SAIR).
drop function if exists private.papers_owed(uuid);
create or replace function private.papers_owed(p_conversation uuid)
returns table (need_id uuid, case_id uuid, name text, kind text, refused_reason text, whose text, own boolean,
               essential boolean)
language sql stable security definer set search_path = ''
as $$
  with v as (
    select c.* from msg.conversations c
    where c.id = p_conversation and c.person_id is not null and c.holder <> 'person'
      and c.last_inbound_at > now() - interval '24 hours'
      and not exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id)
  ),
  k as (
    select kk.id from v
    join cases.parties x on x.person_id = v.person_id
    join cases.cases kk on kk.id = x.case_id
    where kk.stage = 'documents'
      and not exists (select 1 from cases.case_pauses p where p.case_id = kk.id and p.ended_at is null)
    order by kk.opened_at desc limit 1
  )
  select n.id, n.case_id, n.name, n.kind, n.reason,
         case when n.party_id is null or x.person_id = v.person_id then null
              else split_part(btrim(p.full_name), ' ', 1) end,
         n.party_id is null or x.person_id = v.person_id,
         n.essential
  from v, k
  join cases.needs n on n.case_id = k.id
  left join cases.parties x on x.id = n.party_id
  left join core.people p on p.id = x.person_id
  where n.state in ('owed', 'refused')
    and (n.party_id is null or x.person_id = v.person_id
         or exists (select 1 from cases.parties g where g.case_id = k.id and g.guardian_of = n.party_id
                    and g.person_id = v.person_id))
  order by n.essential desc, (n.state = 'refused') desc, n.created_at, n.key
$$;
