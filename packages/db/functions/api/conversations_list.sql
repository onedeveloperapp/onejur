-- The firm's conversations (parity AT-020, AT-048): by view (all, with the team, with OneJur), one filter (the window
-- closing in 4 hours, waiting 2 hours, unread, OneJur's answer waiting for "Enviar", only mine, a message that did not
-- go, asked to stop), a search over the names (the firm's, the WhatsApp's, the record's), the number and the words of
-- the messages, and an order (the newest, or who waits the longest); each row with who holds it, since when the client
-- waits, the area of their latest case and who wrote last; fifty a page, with the total.
drop function if exists api.conversations_list(text, int);
create or replace function api.conversations_list(p_view text, p_page int, p_filter text default null,
  p_query text default null, p_order text default null)
returns table (id uuid, wa_id text, name text, person_id uuid, last_message_at timestamptz, last_preview text,
               last_direction text, unread int, holder text, held_by text, stopped boolean, waits_since timestamptz,
               area text, total bigint)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(btrim(coalesce(p_query, '')), '') as words,
           nullif(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '') as digits
  ),
  rows as (
    select c.*, coalesce(p.full_name, k.saved_name, c.profile_name) as shown, h.display_name as holder_name,
           exists (select 1 from msg.stops s where s.org_id = c.org_id and s.wa_id = c.wa_id) as is_stopped,
           coalesce(w.waits_team_since,
                    case when c.last_direction = 'in' then (
                      select min(coalesce(m.wa_at, m.created_at)) from msg.messages m
                      where m.conversation_id = c.id and m.direction = 'in'
                        and coalesce(m.wa_at, m.created_at) > coalesce((
                          select max(coalesce(o.wa_at, o.created_at)) from msg.messages o
                          where o.conversation_id = c.id and o.direction = 'out'), '-infinity'::timestamptz)) end)
             as waiting,
           (select a.name from cases.parties x join cases.cases kk on kk.id = x.case_id
            join core.firm_areas a on a.id = kk.area_id
            where x.person_id = c.person_id order by kk.opened_at desc limit 1) as area_name,
           w.draft is not null as has_draft, w.waits_team_since is not null as waits_team
    from core.memberships me
    join msg.conversations c on c.org_id = me.org_id
    left join core.people p on p.id = c.person_id
    left join msg.contacts k on k.number_id = c.number_id and k.wa_id = c.wa_id
    left join core.profiles h on h.id = c.held_by
    left join msg.conversation_flow w on w.conversation_id = c.id
    where me.user_id = auth.uid() and me.org_id = private.firm() and private.aal_ok()
  )
  select r.id, r.wa_id, r.shown, r.person_id, r.last_message_at, r.last_preview, r.last_direction, r.unread, r.holder,
         r.holder_name, r.is_stopped, r.waiting, r.area_name, count(*) over ()
  from rows r, q
  where case coalesce(p_view, 'todas')
          when 'equipe' then r.holder <> 'onejur' or r.waits_team or r.has_draft
          when 'onejur' then r.holder = 'onejur'
          else true
        end
    and case coalesce(p_filter, '')
          when 'janela' then r.last_inbound_at between now() - interval '24 hours' and now() - interval '20 hours'
          when 'espera' then r.waiting < now() - interval '2 hours'
          when 'nao_lidas' then r.unread > 0
          when 'rascunho' then r.has_draft
          when 'minhas' then r.held_by = auth.uid()
          when 'falhas' then exists (select 1 from msg.messages m where m.conversation_id = r.id and m.state = 'failed'
                                     and m.created_at > now() - interval '7 days')
          when 'pararam' then r.is_stopped
          else true
        end
    and (q.words is null
         or r.shown ilike '%' || replace(replace(q.words, '%', ''), '_', '') || '%'
         or r.profile_name ilike '%' || replace(replace(q.words, '%', ''), '_', '') || '%'
         or (q.digits is not null and char_length(q.digits) >= 4 and r.wa_id like '%' || q.digits || '%')
         or (char_length(q.words) >= 3 and exists (
               select 1 from msg.messages m where m.conversation_id = r.id
                 and m.body ilike '%' || replace(replace(q.words, '%', ''), '_', '') || '%')))
  order by case when p_order = 'espera' then r.waiting end asc nulls last,
           r.last_message_at desc nulls last, r.created_at desc
  limit 50 offset (greatest(coalesce(p_page, 1), 1) - 1) * 50
$$;
