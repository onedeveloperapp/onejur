-- The firm's conversations, the newest first, a page at a time (parity AT-020, the attendance's list), for a person of
-- the firm at aal2: by view (all; waiting for the firm, held by a person or with unread messages; with OneJur), each with
-- who it is, its last message and who holds it.
create or replace function api.conversations_list(p_view text, p_page int)
returns table (id uuid, wa_id text, name text, person_id uuid, last_message_at timestamptz, last_preview text,
               last_direction text, unread int, holder text, held_by text, stopped boolean, total bigint)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.wa_id, coalesce(p.full_name, k.saved_name, c.profile_name), c.person_id, c.last_message_at,
         c.last_preview, c.last_direction, c.unread, c.holder, h.display_name,
         exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id),
         count(*) over ()
  from core.memberships me
  join msg.conversations c on c.org_id = me.org_id
  left join core.people p on p.id = c.person_id
  left join msg.contacts k on k.number_id = c.number_id and k.wa_id = c.wa_id
  left join core.profiles h on h.id = c.held_by
  where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
    and case coalesce(p_view, 'todas')
          when 'equipe' then c.holder <> 'onejur' or exists (
            select 1 from msg.conversation_flow w where w.conversation_id = c.id
              and (w.waits_team_since is not null or w.draft is not null))
          when 'onejur' then c.holder = 'onejur'
          else true
        end
  order by c.last_message_at desc nulls last, c.created_at desc
  limit 50 offset (greatest(coalesce(p_page, 1), 1) - 1) * 50
$$;
