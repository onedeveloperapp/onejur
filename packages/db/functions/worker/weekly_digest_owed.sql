-- Who is owed the weekly summary of a week (parity TR-080; docs/PLANO.md 4.5, work.weekly_digest): of a few firms at a
-- time, each person who decides for the firm, with an address, who did not stop it and has no notice of that week yet,
-- with the firm's week in numbers (the same for each of them), from which the worker's rule says whether there is
-- anything to say. Each person's turn is reserved (worker.weekly_digest_reserve) before anything goes, so a firm
-- leaves this list as its people are served.
create or replace function worker.weekly_digest_owed(p_week date, p_firms int) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with owed as (
    select m.org_id, m.user_id
    from core.memberships m
    join auth.users u on u.id = m.user_id
    where coalesce((select s.weekly_digest from core.person_settings s where s.user_id = m.user_id), true)
      and u.email is not null and u.deleted_at is null
      and private.gestao_decides_for(m.org_id, m.user_id)
      and not exists (
        select 1 from ops.outbound_notices n
        where n.kind = 'work.weekly_digest' and n.subject_type = 'person' and n.subject_id = m.user_id::text
          and n.recipient = m.user_id::text and n.occurrence = p_week::text)
  ),
  firms as (
    select distinct o.org_id from owed o order by o.org_id limit greatest(coalesce(p_firms, 5), 1)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'org_id', f.org_id,
    'people', (select jsonb_agg(o.user_id order by o.user_id) from owed o where o.org_id = f.org_id),
    'facts', private.gestao_week_facts(f.org_id, p_week)) order by f.org_id), '[]'::jsonb)
  from firms f
$$;
