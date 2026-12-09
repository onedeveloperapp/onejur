-- The person's bell: the latest notices and how many are new since they last looked.
create or replace function api.my_bell(p_limit int default 30)
returns table (id bigint, kind text, message_key text, params jsonb, link text, created_at timestamptz, is_new boolean)
language sql stable
as $$
  select n.id, n.kind, n.message_key, n.params, n.link, n.created_at,
         n.created_at > coalesce((select b.seen_until from msg.bell_state b where b.user_id = (select auth.uid())), '-infinity')
  from msg.notifications n
  where n.user_id = (select auth.uid())
  order by n.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100)
$$;
