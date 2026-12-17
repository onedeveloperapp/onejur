-- lawsuits.plan is due for every open case whose claimants all signed and that has no lawsuit and no job of it (E: the
-- hourly net), as worker.case_advance enqueues it.
create or replace function worker.reconcile_lawsuit_plan() returns int
language sql volatile security definer set search_path = ''
as $$
  select count(private.enqueue('lawsuits.plan', c.id::text, c.org_id))::int
  from cases.cases c
  where c.stage not in ('closed', 'refused')
    and not exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id)
    and exists (select 1 from cases.parties p where p.case_id = c.id and p.role = 'author')
    and not exists (
      select 1 from cases.parties p
      where p.case_id = c.id and p.role = 'author'
        and not exists (select 1 from docs.case_papers x join docs.signature_envelopes e
                          on e.paper_id = x.id and e.document_id = x.document_id and e.state = 'signed'
                        where x.party_id = p.id and x.kind = 'power_of_attorney' and x.state = 'issued'))
    and not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.plan' and j.key = c.id::text)
$$;
