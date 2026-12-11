-- What a case's facts make due (docs/PLANO.md 4.5, case-advance; parity CA-047, CA-048): once every essential
-- document the case asks its client is accepted, a power of attorney for each claimant who has none (one a person
-- cancelled stays cancelled), issued on the firm's paper by docs.papers_issue; and a paper that waited for a fact the
-- record lacked is tried again once the record has it (private.paper_ready). Nothing for a closed case. Returns how many papers it set issuing.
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
    update docs.case_papers x set state = 'issuing', missing = null, state_since = now()
    where x.case_id = c.id and x.state = 'incomplete' and private.paper_ready(x.id)
    returning x.id
  loop
    perform private.enqueue('docs.papers_issue', v_id::text, c.org_id);
    v_count := v_count + 1;
  end loop;
  if v_count > 0 then
    perform private.enqueue('cases.state', c.id::text, c.org_id);
  end if;
  return v_count;
end
$$;
