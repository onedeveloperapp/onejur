-- How many of the firm's people stand at each stage of the funnel (parity CA-092: each card says its share of the
-- total and opens the list of the same size), for a person of the firm at aal2.
drop function if exists api.people_counts();
create or replace function api.people_counts()
returns table (todos bigint, client bigint, lead bigint, unqualified bigint, contact bigint)
language sql stable security definer set search_path = ''
as $$
  select
    count(*),
    count(*) filter (where p.funnel_stage = 'client'),
    count(*) filter (where p.funnel_stage = 'lead'),
    count(*) filter (where p.funnel_stage = 'unqualified'),
    count(*) filter (where p.funnel_stage = 'contact')
  from core.memberships m
  join core.people p on p.org_id = m.org_id
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
$$;
