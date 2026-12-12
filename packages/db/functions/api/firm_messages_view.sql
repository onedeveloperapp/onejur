-- The messages a firm may write in its own words, for the Mensagens tab (parity AT-026): each with its moment, the
-- values it must and may carry, its most length, and the firm's text in force (its version, who wrote it and when), or
-- none when the platform's goes.
create or replace function api.firm_messages_view() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'manages', private.attendant_manager(),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'key', m.key, 'moment', m.moment, 'required', to_jsonb(m.required), 'allowed', to_jsonb(m.allowed),
               'max_len', m.max_len,
               'firm', (select jsonb_build_object('version', f.version, 'body', f.body, 'at', f.created_at,
                                                  'by', (select nullif(p.display_name, '') from core.profiles p where p.id = f.created_by))
                        from msg.firm_messages f where f.org_id = me.org_id and f.key = m.key
                        order by f.version desc limit 1))
               order by m.position)
      from msg.platform_messages m where m.module_key is null), '[]'::jsonb))
  from core.memberships me
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
$$;
