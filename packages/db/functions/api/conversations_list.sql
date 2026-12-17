-- The firm's conversations (parity AT-020, AT-048, AT-053): by view (all, waiting for the reader, with OneJur), over the
-- one set the counts read (private.inbox_rows: the filter, the area, who holds it and the search); each row with what of
-- it waits for the reader and why, who holds it, since when the client waits and whose turn it is, the area of their
-- latest case, whether it came from an ad, and who wrote the last message (the client, a person of the firm by name,
-- OneJur or the firm's phone); fifty a page, ordered down to the row's id, with the total.
drop function if exists api.conversations_list(text, int);
-- The rows gained whether the conversation came from an ad (AT-016), and the list the filters by area and by who holds
-- it (AT-048); then what waits for the reader, whose turn the wait is and who wrote last.
drop function if exists api.conversations_list(text, int, text, text, text);
drop function if exists api.conversations_list(text, int, text, text, text, uuid, text);
create or replace function api.conversations_list(p_view text, p_page int, p_filter text default null,
  p_query text default null, p_order text default null, p_area uuid default null, p_holder text default null)
returns table (id uuid, wa_id text, name text, person_id uuid, last_message_at timestamptz, last_preview text,
               last_direction text, unread int, holder text, held_by text, stopped boolean, waits_since timestamptz,
               wait_owner text, area text, from_ad boolean, owes text, last_author text, last_by text,
               last_by_me boolean, total bigint)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.wa_id, p.name, p.person_id, p.last_message_at, p.last_preview, p.last_direction, p.unread, p.holder,
         p.holder_name, p.stopped, p.waits_since, p.wait_owner, p.area, p.from_ad, p.owes, l.author, l.by, l.by_me,
         p.total
  from (
    select r.*, count(*) over () as total
    from private.inbox_rows(p_filter, p_query, p_area, p_holder) r
    where case coalesce(p_view, 'todas')
            when 'equipe' then r.owes is not null
            when 'onejur' then r.holder = 'onejur'
            else true
          end
    order by case when p_order = 'espera' then r.waits_since end asc nulls last,
             r.last_message_at desc nulls last, r.created_at desc, r.id
    limit 50 offset (greatest(coalesce(p_page, 1), 1) - 1) * 50
  ) p
  -- Who wrote the last message, for the row's preview (AT-020): read for the page's rows alone.
  left join lateral (select m.author, b.display_name as by, m.sent_by = auth.uid() as by_me
                     from msg.messages m left join core.profiles b on b.id = m.sent_by
                     where m.conversation_id = p.id and m.kind not in ('reaction', 'system')
                     order by m.created_at desc, m.id desc limit 1) l on true
  order by case when p_order = 'espera' then p.waits_since end asc nulls last,
           p.last_message_at desc nulls last, p.created_at desc, p.id
$$;
