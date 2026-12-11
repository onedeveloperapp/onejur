-- The predicate of ai.approval_waiting (the hourly check of attention): each answer of the AI that waits for a person,
-- for the functions its task named when it entered, since it entered.
create or replace function private.attention_ai_approval() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select a.org_id, 'approval', a.id::text, a.case_id, null::uuid, a.created_at, null::timestamptz, null::timestamptz,
         '{}'::jsonb, a.approver_functions
  from ai.approvals a
  where a.status = 'pending'
$$;
