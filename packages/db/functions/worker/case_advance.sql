-- What a case's facts make due (docs/PLANO.md 4.5, case-advance; parity CA-047, CA-048): once every essential
-- document the case asks its client is accepted, a power of attorney for each claimant who has none (one a person
-- cancelled stays cancelled), and the fee contract for the first claimant where the firm has its own default model of
-- one (OneJur writes no contract of its own; the user, 2026-12-17), issued on the firm's paper by docs.papers_issue; and
-- a paper that waited for a fact the
-- record lacked is tried again once the record has it (private.paper_ready); and an issued paper goes to be signed
-- where the firm lets OneJur send alone; once every claimant signed, the lawsuit is planned (lawsuits.plan). Nothing
-- for a closed case. With a paper signed and every essential document accepted, the case's closing is asked at once
-- (work.closing, TR-056), so the goals count it now and not at the hourly net. Returns how many papers it moved.
create or replace function worker.case_advance(p_case uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
  v_id uuid;
  v_count int := 0;
begin
  select * into c from cases.cases x where x.id = p_case for update;
  if not found or c.stage in ('closed', 'refused') then
    return 0;
  end if;
  if not exists (select 1 from cases.needs n where n.case_id = c.id)
     or exists (select 1 from cases.needs n where n.case_id = c.id and n.essential and n.state <> 'accepted') then
    return 0;
  end if;
  for v_id in
    insert into docs.case_papers (org_id, case_id, party_id, kind, model)
    select c.org_id, c.id, p.id, 'power_of_attorney', 'procuracao-geral-v1'
    from cases.parties p
    where p.case_id = c.id and p.role = 'author'
    on conflict (case_id, party_id, kind) do nothing
    returning id
  loop
    perform private.enqueue('docs.papers_issue', v_id::text, c.org_id);
    v_count := v_count + 1;
  end loop;
  for v_id in
    insert into docs.case_papers (org_id, case_id, party_id, kind, model)
    select c.org_id, c.id, p.id, 'fee_contract', 'contrato-escritorio'
    from cases.parties p
    where p.case_id = c.id and p.role = 'author'
      and exists (select 1 from docs.models m
                  where m.org_id = c.org_id and m.document = 'contrato' and m.is_default
                    and (m.module_key is null or m.module_key = c.module_key))
      and not exists (select 1 from docs.case_papers x where x.case_id = c.id and x.kind = 'fee_contract')
    order by p.position, p.id
    limit 1
    on conflict (case_id, party_id, kind) do nothing
    returning id
  loop
    perform private.enqueue('docs.papers_issue', v_id::text, c.org_id);
    v_count := v_count + 1;
  end loop;
  for v_id in
    update docs.case_papers x set state = 'issuing', missing = null, state_since = now()
    where x.case_id = c.id and x.state = 'incomplete' and private.paper_ready(x.id)
    returning x.id
  loop
    perform private.enqueue('docs.papers_issue', v_id::text, c.org_id);
    v_count := v_count + 1;
  end loop;
  -- An issued paper with no request to sign its version goes to be signed at the firm's account where the firm lets
  -- OneJur send alone (send_signature_papers, auto by default; parity CA-049). One whose request ended waits for a
  -- person; with no account connected, the card says so.
  if (select m.mode from private.autonomy_mode(c.org_id, 'send_signature_papers') m) = 'auto'
     and exists (select 1 from private.signature_account(c.org_id)) then
    for v_id in
      select x.id from docs.case_papers x
      where x.case_id = c.id and x.state = 'issued' and x.document_id is not null
        and not exists (select 1 from docs.signature_envelopes e
                        where e.paper_id = x.id and e.document_id = x.document_id)
      order by x.created_at
    loop
      perform private.signature_reserve(v_id, null);
      v_count := v_count + 1;
    end loop;
  end if;
  -- Every claimant signed their power of attorney and the case has no lawsuit yet: OneJur plans it (TB-016). The fee
  -- contract does not hold the plan: it sets the case's fees once signed.
  if not exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id)
     and exists (select 1 from cases.parties p where p.case_id = c.id and p.role = 'author')
     and not exists (
       select 1 from cases.parties p
       where p.case_id = c.id and p.role = 'author'
         and not exists (select 1 from docs.case_papers x join docs.signature_envelopes e
                           on e.paper_id = x.id and e.document_id = x.document_id and e.state = 'signed'
                         where x.party_id = p.id and x.kind = 'power_of_attorney' and x.state = 'issued')) then
    perform private.enqueue('lawsuits.plan', c.id::text, c.org_id);
  end if;
  -- A confirmed plan, the opposing party named and the account in order: OneJur writes the petition (IA-032).
  for v_id in select private.piece_due(c.id) loop
    perform private.piece_start(v_id, null);
  end loop;
  -- The account changed since a piece of OneJur's left something to complete: written again, once per change (IA-042).
  perform private.piece_redo(c.id);
  -- A paper signed and the essential documents accepted, the closing not kept yet: computed now (TR-056).
  if exists (select 1 from docs.signature_envelopes e where e.case_id = c.id and e.state = 'signed')
     and not exists (select 1 from cases.closings k where k.case_id = c.id and k.closed_at is not null) then
    perform private.enqueue('work.closing', c.id::text, c.org_id);
  end if;
  if v_count > 0 then
    perform private.enqueue('cases.state', c.id::text, c.org_id);
  end if;
  return v_count;
end
$$;
