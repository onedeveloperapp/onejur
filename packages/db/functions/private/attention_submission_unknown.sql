-- A filing whose answer OneJur could not read (parity TB-094): its lawyer looks in the court's system and keeps the
-- receipt, or says it never got there.
create or replace function private.attention_submission_unknown() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select s.org_id, 'submission', s.id::text, l.case_id, coalesce(b.user_id, s.created_by),
         null::timestamptz, null::timestamptz, null::timestamptz,
         jsonb_build_object('court', l.court), null::core.firm_function[]
  from filing.submissions s
  join lawsuits.lawsuits l on l.id = s.lawsuit_id
  left join filing.batches b on b.id = s.batch_id
  where s.state = 'unknown' and not exists (select 1 from filing.receipts r where r.lawsuit_id = l.id)
$$;
