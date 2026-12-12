-- How many conversations each view of the attendance holds, over every conversation of the firm (parity AT-048), and
-- how many wait for the team, the number the bell and the views say alike.
create or replace function api.conversations_counts() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'todas', count(*),
    'equipe', count(*) filter (where c.holder <> 'onejur' or w.waits_team_since is not null or w.draft is not null),
    'onejur', count(*) filter (where c.holder = 'onejur'))
  from core.memberships me
  join msg.conversations c on c.org_id = me.org_id
  left join msg.conversation_flow w on w.conversation_id = c.id
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
