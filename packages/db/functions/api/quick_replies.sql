-- The firm's ready answers, by shortcut, and the people of the firm a note may cite (parity AT-050, AT-056), for a
-- person of the firm at aal2.
create or replace function api.quick_replies() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'replies', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'shortcut', q.shortcut, 'body', q.body)
                                          order by q.shortcut)
                         from msg.quick_replies q where q.org_id = me.org_id), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(p.display_name, 'Pessoa'))
                                         order by p.display_name)
                        from core.memberships m join core.profiles p on p.id = m.user_id
                        where m.org_id = me.org_id and m.user_id <> auth.uid()), '[]'::jsonb))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
