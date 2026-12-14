-- A judgment that became final whose next step asks the lawyer (parity TB-067): draw the deposit, ask the rest, or
-- enforce it with the fine.
create or replace function private.attention_amount_step() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select a.org_id, 'lawsuit', a.lawsuit_id::text, a.case_id,
         (select w.user_id from lawsuits.lawyers w where w.lawsuit_id = a.lawsuit_id order by w.position limit 1),
         null::timestamptz, null::timestamptz, null::timestamptz, jsonb_build_object('step', a.step),
         null::core.firm_function[]
  from lawsuits.amounts a
  where a.step in ('complementacao', 'cumprimento', 'levantamento')
    and not exists (select 1 from lawsuits.facts x where x.lawsuit_id = a.lawsuit_id and x.kind = 'arquivamento'
                    and x.status = 'kept')
$$;
