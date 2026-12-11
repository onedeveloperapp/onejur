-- The firms whose letterhead OneJur copied and nobody confirmed yet (parity ID-033): the one fact the copy
-- (worker.letterhead_converted) opens the line core.letterhead_confirm by and the confirmation, a new letterhead or its
-- removal closes it by, and the hourly check reads, so they never disagree.
create or replace function private.attention_letterhead_confirm() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select l.org_id, 'letterhead', l.org_id::text, null::uuid, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from core.firm_letterheads l
  where l.state = 'ready' and l.confirmed_at is null
$$;
