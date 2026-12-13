-- How many conversations each view of the attendance holds, over every conversation of the firm (parity AT-048), and
-- how many wait for the team, the number the bell and the views say alike; with the firm's areas, which the list's
-- filter by area offers (only the firm's own, general first).
create or replace function api.conversations_counts() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'todas', count(*),
    'equipe', count(*) filter (where private.team_owes(c.id)),
    'onejur', count(*) filter (where c.holder = 'onejur'),
    'areas', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by a.name), '[]'::jsonb)
              from core.firm_areas a where a.org_id = private.firm() and a.removed_at is null))
  from core.memberships me
  join msg.conversations c on c.org_id = me.org_id
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
