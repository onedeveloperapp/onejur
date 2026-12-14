-- Why a submission on the court's screen may not go now (parity TB-091), or null: its package must still be the one
-- built and checked with nothing holding it, its lawsuit still planned, with no receipt, and signed by the batch's lawyer.
create or replace function private.screen_blocker(p_submission uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when k.status <> 'built' or k.hold_rule is null then 'package_changed'
    when cardinality(k.holds) > 0 then 'package_held'
    when l.status <> 'planned' then 'lawsuit_not_planned'
    when exists (select 1 from filing.receipts r where r.lawsuit_id = l.id) then 'already_filed'
    when not exists (select 1 from lawsuits.lawyers w where w.lawsuit_id = l.id and w.user_id = b.user_id)
      then 'lawyer_gone'
    when k.built_for is distinct from private.lawsuit_fingerprint(l.id) then 'package_changed'
  end
  from filing.submissions s
  join filing.packages k on k.id = s.package_id
  join lawsuits.lawsuits l on l.id = s.lawsuit_id
  join filing.batches b on b.id = s.batch_id
  where s.id = p_submission
$$;
