-- The ways after a decision (parity TB-068): kept with the one OneJur recommends, waiting for the lawsuit's lawyer.
create or replace function worker.paths_saved(p_fact uuid, p_options jsonb, p_recommended text, p_rule text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  f lawsuits.facts;
  v_id uuid;
begin
  select * into f from lawsuits.facts x where x.id = p_fact and x.kind in ('sentenca', 'acordao');
  if not found then
    return null;
  end if;
  insert into lawsuits.judgment_paths (org_id, lawsuit_id, case_id, fact_id, stage, options, recommended, rule)
  values (f.org_id, f.lawsuit_id, f.case_id, f.id, f.kind, coalesce(p_options, '[]'::jsonb), p_recommended, p_rule)
  on conflict (fact_id) do nothing
  returning id into v_id;
  if v_id is not null then
    perform private.attention_open('lawsuits.judgment_path', f.org_id, 'path', v_id::text, f.case_id,
      (select w.user_id from lawsuits.lawyers w where w.lawsuit_id = f.lawsuit_id order by w.position limit 1));
    perform private.record_work('lawsuits.judgment_paths', f.org_id, f.case_id, 'lawsuit', f.lawsuit_id::text);
  end if;
  return v_id;
end
$$;
