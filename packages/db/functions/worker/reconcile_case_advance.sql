-- cases.advance is due for every open case whose essential documents are all accepted and that still has a claimant
-- with no power of attorney, no fee contract while the firm has its own model of one, a paper that waited for a fact
-- the record now has, or an issued paper OneJur sends alone to be signed and has not, with no job (E: the hourly net).
create or replace function worker.reconcile_case_advance() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('cases.advance', c.id::text, c.org_id, '{}'::jsonb))::int
  from cases.cases c
  where c.stage not in ('closed', 'refused')
    and exists (select 1 from cases.needs n where n.case_id = c.id)
    and not exists (select 1 from cases.needs n where n.case_id = c.id and n.essential and n.state <> 'accepted')
    and (exists (select 1 from cases.parties p where p.case_id = c.id and p.role = 'author'
                 and not exists (select 1 from docs.case_papers x where x.party_id = p.id and x.kind = 'power_of_attorney'))
         or (exists (select 1 from cases.parties p where p.case_id = c.id and p.role = 'author')
             and exists (select 1 from docs.models m
                         where m.org_id = c.org_id and m.document = 'contrato' and m.is_default
                           and (m.module_key is null or m.module_key = c.module_key))
             and not exists (select 1 from docs.case_papers x where x.case_id = c.id and x.kind = 'fee_contract'))
         or exists (select 1 from docs.case_papers x
                    where x.case_id = c.id and x.state = 'incomplete' and private.paper_ready(x.id))
         or (exists (select 1 from docs.case_papers x
                     where x.case_id = c.id and x.state = 'issued' and x.document_id is not null
                       and not exists (select 1 from docs.signature_envelopes e
                                       where e.paper_id = x.id and e.document_id = x.document_id))
             and exists (select 1 from private.signature_account(c.org_id))
             and (select m.mode from private.autonomy_mode(c.org_id, 'send_signature_papers') m) = 'auto'))
    and not exists (select 1 from ops.jobs j where j.kind = 'cases.advance' and j.key = c.id::text)
$$;
