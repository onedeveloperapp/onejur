-- How many of the firm's cases each view of the list holds, by the same filters the list applies (parity CA-081: the
-- counts of each filter match its list), for a person of the firm at aal2.
drop function if exists api.cases_counts(uuid);
create or replace function api.cases_counts(p_area uuid)
returns table (abertos bigint, escritorio bigint, cliente bigint, parados bigint, encerrados bigint)
language sql stable security definer set search_path = ''
as $$
  select
    count(*) filter (where c.stage not in ('closed', 'refused')),
    count(*) filter (where c.stage not in ('closed', 'refused') and s.holder = 'firm'),
    count(*) filter (where c.stage not in ('closed', 'refused') and s.holder = 'client'),
    count(*) filter (where c.stage not in ('closed', 'refused') and s.stagnant_after <= now()),
    count(*) filter (where c.stage in ('closed', 'refused'))
  from core.memberships m
  join cases.cases c on c.org_id = m.org_id
  left join cases.case_state s on s.case_id = c.id
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
    and (p_area is null or c.area_id = p_area)
$$;
