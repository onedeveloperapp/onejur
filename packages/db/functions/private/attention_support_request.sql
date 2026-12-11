-- The predicate of core.support_request (the hourly check of attention): each firm with an open support request and
-- no access open now waits for who decides for it, since the request was made.
create or replace function private.attention_support_request() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select r.org_id, 'firm', r.org_id::text, null::uuid, null::uuid, r.requested_at, null::timestamptz,
         null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from ops.support_requests r
  where r.closed_at is null
    and not exists (
      select 1 from core.support_authorizations a
      where a.org_id = r.org_id and a.ended_at is null and a.ends_at > now()
    )
$$;
