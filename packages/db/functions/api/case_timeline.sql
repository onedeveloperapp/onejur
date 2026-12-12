-- The timeline of a case (parity CA-026), for a person of the firm at aal2: everything that happened in it, the newest
-- first, a page at a time (the events before p_before), each with who acted (a person of the firm, the support, the
-- client, OneJur or the AI) and its ids and numbers, never words. Only grows. Empty for a case not of the reader's
-- firm.
create or replace function api.case_timeline(p_case uuid, p_before bigint, p_size int)
returns table (id bigint, kind text, actor_type text, actor text, detail jsonb, at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select e.id, e.kind, e.actor_type, p.display_name, e.detail, e.at
  from core.memberships m
  join cases.cases c on c.org_id = m.org_id and c.id = p_case
  join ops.entity_events e on e.entity_type = 'case' and e.entity_id = c.id::text and e.org_id = c.org_id
  left join core.profiles p on p.id = e.actor_id and e.actor_type in ('person', 'support')
  where m.user_id = auth.uid() and m.org_id = private.firm() and private.aal_ok()
    and (p_before is null or e.id < p_before)
  order by e.id desc
  limit greatest(1, least(coalesce(p_size, 20), 50))
$$;
