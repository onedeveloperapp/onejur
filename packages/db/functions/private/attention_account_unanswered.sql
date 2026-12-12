-- The predicate of cases.account_unanswered (the hourly check of attention): each case whose account waits for a sócio
-- or an advogado to go on without the answers, since its order became the case's.
create or replace function private.attention_account_unanswered() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select o.org_id, 'case', o.case_id::text, o.case_id, null::uuid, o.state_since, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from cases.account_order o
  where private.account_unanswered(o.case_id)
$$;
