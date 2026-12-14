-- The facts a publication says of its lawsuit (parity TB-063 to TB-066): kept as OneJur's, with the court's words,
-- where the firm lets OneJur record them (record_outcome); otherwise waiting for a person to confirm. Each kind once per
-- publication. Then whether the case is over (TB-069). Returns how many facts.
create or replace function worker.outcome_saved(p_publication uuid, p_facts jsonb, p_rule text) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.publications;
  v_auto boolean;
  v_count int;
begin
  select * into p from lawsuits.publications x where x.id = p_publication for update;
  if not found or p.outcome_read_at is not null or p.lawsuit_id is null then
    return 0;
  end if;
  v_auto := (select m.mode from private.autonomy_mode(p.org_id, 'record_outcome') m) = 'auto';
  insert into lawsuits.facts (org_id, lawsuit_id, case_id, publication_id, kind, result, cents, per_claimant, claims,
    release, words, rule, status)
  select p.org_id, p.lawsuit_id, l.case_id, p.id, f ->> 'kind', f ->> 'result', (f ->> 'cents')::bigint,
         coalesce((f ->> 'perClaimant')::boolean, false), coalesce(f -> 'claims', '[]'::jsonb), f ->> 'release',
         left(f ->> 'words', 400), p_rule, case when v_auto then 'kept' else 'to_confirm' end
  from jsonb_array_elements(coalesce(p_facts, '[]'::jsonb)) f
  join lawsuits.lawsuits l on l.id = p.lawsuit_id
  on conflict do nothing;
  get diagnostics v_count = row_count;
  update lawsuits.publications set outcome_read_at = now() where id = p.id;
  if v_count > 0 then
    perform private.record_work('lawsuits.outcome_read', p.org_id, p.case_id, 'publication', p.id::text);
    perform private.record_event('case', p.case_id::text, p.org_id, 'case.outcome_read',
      jsonb_build_object('facts', v_count, 'alone', v_auto));
    if not v_auto then
      perform private.attention_open('lawsuits.outcome_fact', p.org_id, 'publication', p.id::text, p.case_id);
    end if;
    -- The deadlines a decision opens (TB-040).
    perform private.judgment_deadlines(x.id) from lawsuits.facts x where x.publication_id = p.id and x.status = 'kept';
    perform private.case_close_check(p.case_id);
    -- What the judgment is worth, and the ways after a decision (TB-067, TB-068).
    perform private.enqueue('lawsuits.amount_due', p.lawsuit_id::text, p.org_id);
    perform private.enqueue('lawsuits.judgment_paths', p.lawsuit_id::text, p.org_id);
    perform private.enqueue('cases.state', p.case_id::text, p.org_id);
  end if;
  return v_count;
end
$$;
