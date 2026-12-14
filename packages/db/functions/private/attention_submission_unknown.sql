-- What came back of a filing (parity TB-083, TB-094): refused, failed, or sent with no answer read. Its lawyer looks
-- in the court's system and keeps the receipt, says it never got there, or files it again; never a line of the case
-- alone.
create or replace function private.attention_submission_unknown() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'submission', s.id::text, l.case_id, coalesce(b.user_id, s.created_by),
         null::timestamptz, null::timestamptz, null::timestamptz,
         jsonb_build_object('court', l.court, 'state', s.state), null::core.firm_function[]
  from filing.submissions s
  join lawsuits.lawsuits l on l.id = s.lawsuit_id
  left join filing.batches b on b.id = s.batch_id
  where s.state in ('unknown', 'refused', 'failed') and s.ended_at > now() - interval '30 days'
    and not exists (select 1 from filing.receipts r where r.lawsuit_id = l.id)
    and not exists (select 1 from filing.submissions x where x.package_id = s.package_id and x.created_at > s.created_at)
$$;
