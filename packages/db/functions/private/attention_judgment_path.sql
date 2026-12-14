-- The ways after a decision, waiting for the lawsuit's lawyer to decide (parity TB-068).
create or replace function private.attention_judgment_path() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select j.org_id, 'path', j.id::text, j.case_id,
         (select w.user_id from lawsuits.lawyers w where w.lawsuit_id = j.lawsuit_id order by w.position limit 1),
         null::timestamptz, null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.judgment_paths j
  where j.decided_at is null
$$;
