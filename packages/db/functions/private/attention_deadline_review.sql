-- The deadlines to be seen again (parity TB-038): a publication the court cancelled, a count that changed under a
-- confirmed day, or a count the rule could not make.
create or replace function private.attention_deadline_review() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select d.org_id, 'deadline', d.id::text, d.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('code', d.review_reason), null::core.firm_function[]
  from lawsuits.deadlines d
  where d.status = 'review'
$$;
